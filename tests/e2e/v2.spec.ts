import { test, expect } from "@playwright/test";

const demoPath = "/analises/00000000-0000-4000-8000-000000000001";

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
