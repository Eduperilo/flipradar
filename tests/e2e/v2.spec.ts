import { test, expect } from "@playwright/test";

const demoPath = "/analises/00000000-0000-4000-8000-000000000001";

test("duas abas disputam a mesma revisão com Web Locks reais", async ({ context }) => {
  const pages = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all(
    pages.map(async (page, index) => {
      await page.goto(demoPath);
      await page.getByRole("button", { name: "Editar", exact: true }).click();
      await page.locator("#analysis-purchasePrice:visible").fill(String(190000 + index * 10000));
    }),
  );
  await Promise.all(
    pages.map((page) =>
      page.getByRole("button", { name: "Salvar alterações", exact: true }).click(),
    ),
  );
  await expect
    .poll(async () => {
      const conflicts = await Promise.all(
        pages.map((page) =>
          page.getByText("Esta análise foi alterada em outro local.", { exact: true }).count(),
        ),
      );
      return conflicts.reduce((sum, count) => sum + count, 0);
    })
    .toBe(1);
  const stored = await pages[0].evaluate(
    () => JSON.parse(localStorage.getItem("flipradar:analyses:v1")!).analyses[0],
  );
  expect(stored.version).toBe(2);
  expect([190000, 200000]).toContain(stored.input.purchasePrice);
});

for (const editor of ["formulário", "premissas"] as const) {
  test(`reconciliação não avança a versão-base do ${editor}`, async ({ context }) => {
    const pageA = await context.newPage();
    const pageB = await context.newPage();
    await pageB.addInitScript(() => {
      const original = navigator.locks.request.bind(navigator.locks);
      let calls = 0;
      Object.defineProperty(navigator.locks, "request", {
        value: async (
          name: string,
          options: LockOptions,
          callback: LockGrantedCallback<unknown>,
        ) => {
          if (name === "flipradar:demo:portfolio" && ++calls === 3) {
            await new Promise<void>((resolve) => {
              (window as unknown as { releaseReconciliation: () => void }).releaseReconciliation =
                resolve;
            });
          }
          const result = await original(name, options, callback);
          if (calls === 3) document.documentElement.dataset.reconciled = "yes";
          return result;
        },
      });
    });
    await pageB.goto(demoPath);
    await pageB.getByRole("button", { name: "Duplicar análise" }).click();
    await expect(pageB.getByRole("heading", { name: /— cópia/ })).toBeVisible();
    await pageB.getByRole("link", { name: "Todas as análises" }).click();
    await pageB.locator(`a[href="${demoPath}"]:visible`).first().click();
    if (editor === "formulário") {
      await pageB.getByRole("button", { name: "Editar", exact: true }).click();
      await pageB.locator("#analysis-purchasePrice:visible").fill("190000");
    } else {
      await pageB.getByRole("button", { name: "Editar premissas" }).click();
      await pageB.locator("#conservative-resalePercent").fill("-20");
    }
    await pageA.goto(demoPath);
    await pageA.getByRole("button", { name: "Editar", exact: true }).click();
    await pageA.locator("#analysis-purchasePrice:visible").fill("210000");
    await pageA.getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(pageA.getByRole("heading", { name: "Apartamento Águas Claras" })).toBeVisible();
    await pageB.evaluate(() =>
      (window as unknown as { releaseReconciliation: () => void }).releaseReconciliation(),
    );
    await expect(pageB.locator("html")).toHaveAttribute("data-reconciled", "yes");
    if (editor === "formulário") {
      await expect(pageB.locator("#analysis-purchasePrice:visible")).toHaveValue("190000");
      await pageB.getByRole("button", { name: "Salvar alterações", exact: true }).click();
      await expect(
        pageB.getByText("Esta análise foi alterada em outro local.", { exact: true }),
      ).toBeVisible();
    } else {
      await expect(pageB.locator("#conservative-resalePercent")).toHaveValue("-20");
      await pageB.getByRole("button", { name: "Salvar premissas" }).click();
      await expect(pageB.getByText(/premissas foram alteradas em outro local/i)).toBeVisible();
    }
    expect(
      await pageB.evaluate((id) => {
        const records = JSON.parse(localStorage.getItem("flipradar:analyses:v1")!).analyses;
        const record = records.find((entry: { id: string }) => entry.id === id);
        return { version: record.version, purchase: record.input.purchasePrice };
      }, demoPath.split("/").pop()),
    ).toEqual({ version: 2, purchase: 210000 });
  });
}

test("duplica, simula e compara oportunidades sem alterar a original", async ({
  page,
}, testInfo) => {
  await page.goto(demoPath);
  await page.getByRole("button", { name: "Duplicar análise" }).click();
  await expect(
    page.getByRole("heading", { name: /Apartamento Águas Claras — cópia/ }),
  ).toBeVisible();
  const copyUrl = page.url();

  await page.getByLabel("Simulação: Preço de compra").fill("190000");
  const capitalRow = page.locator(".simulator-row").filter({ hasText: "Capital necessário" });
  await expect(capitalRow).toContainText("−R$ 25.000,00");
  await page.getByRole("button", { name: "Restaurar valores" }).click();
  await expect(page.getByLabel("Simulação: Preço de compra")).toHaveValue("215000");
  await page.screenshot({
    path: `test-results/v2-sprint/simulador-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.reload();
  await expect(page.getByLabel("Simulação: Preço de compra")).toHaveValue("215000");

  await page.goto("/comparar");
  await expect(page.getByRole("heading", { name: "Tabela comparativa" })).toBeVisible();
  await expect(page.locator(".comparison-table thead th")).toHaveCount(3);
  await page.getByLabel("ROI alvo comum").fill("25");
  await expect(page.getByText("Compra máxima para o ROI alvo", { exact: true })).toBeVisible();
  await page.screenshot({
    path: `test-results/v2-sprint/comparacao-${testInfo.project.name}.png`,
    fullPage: true,
  });

  await page.goto(copyUrl);
  await page.getByRole("button", { name: "Excluir análise" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir análise" }).click();
});

test("simulador aceita estados intermediários inválidos sem derrubar a análise", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(demoPath);

  const purchase = page.getByLabel("Simulação: Preço de compra");
  await purchase.fill("");
  await expect(page.getByText("Informe um valor numérico válido.", { exact: true })).toBeVisible();
  await expect(page.getByText("Revise os valores da simulação.", { exact: true })).toBeVisible();

  await purchase.fill("-1");
  await expect(page.getByText("O valor não pode ser negativo.", { exact: true })).toBeVisible();
  await page.getByLabel("Simulação: Prazo").fill("1.5");
  await expect(page.getByText("Use um número inteiro de meses.", { exact: true })).toBeVisible();

  await purchase.fill("190000");
  await page.getByLabel("Simulação: Prazo").fill("6");
  await expect(page.getByText("Revise os valores da simulação.", { exact: true })).toHaveCount(0);
  await expect(page.locator(".simulator-row")).toHaveCount(6);
  expect(pageErrors).toEqual([]);
});

test("filtra e exporta a carteira em CSV e JSON", async ({ page }, testInfo) => {
  await page.goto("/analises");
  await page.getByLabel("Filtrar por cidade").selectOption("Brasília");
  await page.getByLabel("Filtrar por bairro").selectOption("Águas Claras");
  await expect(page.getByText("1 de 1 oportunidades")).toBeVisible();
  await page.getByLabel("Filtrar por ROI").selectOption("over20");
  await expect(page.getByRole("heading", { name: "Nenhuma análise encontrada" })).toBeVisible();
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.locator(".analyses-table tbody tr")).toHaveCount(1);

  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  expect((await csvDownload).suggestedFilename()).toBe("flipradar-analises.csv");
  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Backup JSON" }).click();
  expect((await jsonDownload).suggestedFilename()).toBe("flipradar-backup.json");
  await page.screenshot({
    path: `test-results/v2-sprint/listagem-${testInfo.project.name}.png`,
    fullPage: true,
  });
});

test("relatório aciona impressão e comparação permanece contida no mobile", async ({
  page,
}, testInfo) => {
  await page.goto(demoPath);
  await page.evaluate(() => {
    Object.defineProperty(window, "print", {
      value: () => (document.body.dataset.printed = "yes"),
    });
  });
  await page.getByRole("button", { name: "Imprimir / Salvar PDF" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  for (const viewport of [
    { width: 390, height: 664 },
    { width: 430, height: 932 },
    { width: 768, height: 1024 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/comparar");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    await page.screenshot({
      path: `test-results/v2-sprint/comparacao-${viewport.width}-${testInfo.project.name}.png`,
      fullPage: true,
    });
  }
});

test("recuperação de senha mantém mensagem neutra e campos acessíveis", async ({ page }) => {
  await page.goto("/esqueci-senha");
  await expect(page.getByRole("heading", { name: "Redefina sua senha" })).toBeVisible();
  await expect(page.getByLabel("E-mail")).toBeDisabled();
  await page.goto("/redefinir-senha");
  await expect(page.getByRole("heading", { name: "Crie uma nova senha" })).toBeVisible();
  await expect(page.getByLabel("Nova senha", { exact: true })).toBeDisabled();
});

test("avisa antes de descartar alterações não salvas", async ({ page }) => {
  await page.goto("/analises/nova");
  await page.getByLabel("Nome da oportunidade").fill("Rascunho importante");
  expect(
    await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  ).toBe(true);

  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toBe("Descartar as alterações não salvas?");
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByLabel("Nome da oportunidade")).toHaveValue("Rascunho importante");

  page.once("dialog", async (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page).toHaveURL(/\/analises$/);
});

test("duas abas detectam conflito e preservam o draft até resolução explícita", async ({
  context,
}) => {
  const pageA = await context.newPage();
  const pageB = await context.newPage();
  await Promise.all([pageA.goto(demoPath), pageB.goto(demoPath)]);

  await pageA.getByRole("button", { name: "Editar", exact: true }).click();
  await pageA.locator("#analysis-purchasePrice:visible").fill("210000");
  await pageA.getByRole("button", { name: "Salvar alterações", exact: true }).click();

  await pageB.getByRole("button", { name: "Editar", exact: true }).click();
  const draft = pageB.locator("#analysis-purchasePrice:visible");
  await draft.fill("190000");
  await pageB.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await expect(
    pageB.getByText("Esta análise foi alterada em outro local.", { exact: true }),
  ).toBeVisible();
  await expect(draft).toHaveValue("190000");
  await expect(
    pageB.getByRole("button", { name: "Salvar alterações", exact: true }),
  ).toBeDisabled();
  expect(
    await pageB.evaluate(() => {
      const envelope = JSON.parse(localStorage.getItem("flipradar:analyses:v1")!);
      return {
        version: envelope.analyses[0].version,
        purchasePrice: envelope.analyses[0].input.purchasePrice,
      };
    }),
  ).toEqual({ version: 2, purchasePrice: 210000 });

  pageB.once("dialog", (dialog) => dialog.accept());
  await pageB.getByRole("button", { name: "Carregar versão mais recente" }).click();
  await expect(draft).toHaveValue("210000");
  await draft.fill("205000");
  await pageB.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await expect(pageB.getByRole("heading", { name: "Apartamento Águas Claras" })).toBeVisible();
  expect(
    await pageB.evaluate(() => {
      const envelope = JSON.parse(localStorage.getItem("flipradar:analyses:v1")!);
      return envelope.analyses[0].version;
    }),
  ).toBe(3);
});

test("sobrescrita de conflito é explícita e usa a versão atual", async ({ context }) => {
  const pageA = await context.newPage();
  const pageB = await context.newPage();
  await Promise.all([pageA.goto(demoPath), pageB.goto(demoPath)]);
  await pageA.getByRole("button", { name: "Editar", exact: true }).click();
  await pageA.locator("#analysis-purchasePrice:visible").fill("210000");
  await pageA.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await pageB.getByRole("button", { name: "Editar", exact: true }).click();
  await pageB.locator("#analysis-purchasePrice:visible").fill("190000");
  await pageB.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await pageB.getByRole("button", { name: "Sobrescrever com meu rascunho" }).click();
  await expect(pageB.getByRole("heading", { name: "Apartamento Águas Claras" })).toBeVisible();
  expect(
    await pageB.evaluate(() => {
      const analysis = JSON.parse(localStorage.getItem("flipradar:analyses:v1")!).analyses[0];
      return { version: analysis.version, purchasePrice: analysis.input.purchasePrice };
    }),
  ).toEqual({ version: 3, purchasePrice: 190000 });
});

test("premissas e exclusão também recusam versões obsoletas", async ({ context }) => {
  const pageA = await context.newPage();
  const pageB = await context.newPage();
  await Promise.all([pageA.goto(demoPath), pageB.goto(demoPath)]);
  await pageA.getByRole("button", { name: "Editar premissas" }).click();
  await pageB.getByRole("button", { name: "Editar premissas" }).click();
  await pageA.locator("#conservative-resalePercent").fill("-10");
  await pageA.getByRole("button", { name: "Salvar premissas" }).click();
  await pageB.locator("#conservative-resalePercent").fill("-20");
  await pageB.getByRole("button", { name: "Salvar premissas" }).click();
  await expect(pageB.getByText(/premissas foram alteradas em outro local/i)).toBeVisible();
  await expect(pageB.locator("#conservative-resalePercent")).toHaveValue("-20");
  await pageB.getByRole("button", { name: "Sobrescrever com meu rascunho" }).click();
  await expect(pageB.getByRole("dialog")).not.toBeVisible();

  const stalePage = await context.newPage();
  await stalePage.goto(demoPath);
  await pageA.reload();
  await pageA.getByRole("button", { name: "Editar", exact: true }).click();
  await pageA.locator("#analysis-purchasePrice:visible").fill("211000");
  await pageA.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await stalePage.getByRole("button", { name: "Excluir análise" }).click();
  await stalePage.getByRole("dialog").getByRole("button", { name: "Excluir análise" }).click();
  await expect(
    stalePage.locator('[role="alert"]:visible').filter({ hasText: /mudou em outro local/i }),
  ).toBeVisible();
  expect(
    await stalePage.evaluate(() =>
      JSON.parse(localStorage.getItem("flipradar:analyses:v1")!).analyses.some(
        (analysis: { id: string }) => analysis.id === "00000000-0000-4000-8000-000000000001",
      ),
    ),
  ).toBe(true);
});
