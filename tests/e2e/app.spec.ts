import { test, expect, type Page } from "@playwright/test";

const demoPath = "/analises/00000000-0000-4000-8000-000000000001";

async function expectNoHorizontalOverflow(page: Page) {
  const overflowing = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflowing).toBe(false);
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") errors.push(message.text());
  });
  Object.assign(page, { capturedErrors: errors });
});

test.afterEach(async ({ page }) => {
  expect((page as Page & { capturedErrors: string[] }).capturedErrors).toEqual([]);
});

test("dashboard apresenta demonstração, indicadores e gráficos sem overflow", async ({
  page,
}, testInfo) => {
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Cada imóvel, uma decisão mais clara." }),
  ).toBeVisible();
  await expect(page.getByText("R$ 281.800", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("13,6%", { exact: true }).first()).toBeVisible();
  await expect(page.locator(".recharts-surface")).toHaveCount(2);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({
    path: `test-results/dashboard-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "Abrir Apartamento Águas Claras", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Apartamento Águas Claras", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("R$ 279.361,70", { exact: true }).first()).toBeVisible();
  await expect(page.locator(".sensitivity-table td")).toHaveCount(15);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({
    path: `test-results/analysis-${testInfo.project.name}.png`,
    fullPage: true,
  });
});

test("valida, cria, edita, persiste e exclui uma análise", async ({ page }) => {
  await page.goto("/analises/nova");
  await page.getByRole("button", { name: "Salvar análise", exact: true }).click();
  await expect(page.getByText("Dê um nome à oportunidade.")).toBeVisible();
  for (const [name, value] of Object.entries({
    name: "Apartamento Teste Automatizado",
    city: "Brasília",
    neighborhood: "Centro",
    area: "75",
    purchasePrice: "200000",
    renovation: "20000",
    condoMonthly: "1000",
    resalePrice: "300000",
  })) {
    await page.locator(`#analysis-${name}:visible`).fill(value);
  }
  await expect(page.locator(".form-summary").getByText("R$ 54.000", { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Salvar análise", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Apartamento Teste Automatizado", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".detail-metrics").getByText("R$ 228.000", { exact: true }),
  ).toBeVisible();
  const url = page.url();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Apartamento Teste Automatizado", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await page.locator("#analysis-purchasePrice:visible").fill("210000");
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await expect(
    page.locator(".detail-metrics").getByText("R$ 44.000", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Excluir análise", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Apartamento Teste Automatizado", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Excluir análise", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Excluir análise", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Minhas análises", exact: true })).toBeVisible();
  await page.goto(url);
  await expect(
    page.getByRole("heading", { name: "Análise não encontrada", exact: true }),
  ).toBeVisible();
});

test("cenários editáveis persistem e ferramenta de compra máxima reage ao alvo", async ({
  page,
}) => {
  await page.goto(demoPath);
  await expect(
    page.getByRole("heading", { name: "Apartamento Águas Claras", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".purchase-result strong")).toHaveText("R$ 199.866,66");
  await page.getByLabel("Meu ROI desejado").fill("0");
  await expect(page.locator(".purchase-result strong")).toHaveText("R$ 253.200,00");
  await page.getByLabel("Meu ROI desejado").fill("1000");
  await expect(page.locator(".purchase-result strong")).toHaveText("Sem preço viável");
  await page.getByRole("button", { name: "Editar premissas", exact: true }).click();
  await page.locator("#conservative-resalePercent").fill("-10");
  await page.locator("#conservative-monthsDelta").fill("3");
  await page.getByRole("button", { name: "Salvar premissas", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.locator(".scenario-conservative").getByText("R$ 288.000", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".scenario-conservative").getByText("9 meses", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.locator(".scenario-conservative").getByText("R$ 288.000", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Editar premissas", exact: true }).click();
  await expect(page.locator("#conservative-resalePercent")).toHaveValue("-10");
  await page.getByRole("button", { name: "Fechar premissas", exact: true }).click();
});

test("busca sem acentos, estado vazio e navegação acessível", async ({ page }, testInfo) => {
  await page.goto("/analises");
  await page.getByRole("searchbox", { name: "Buscar análises" }).fill("aguas");
  await expect(page.locator(".analyses-table tbody tr")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Buscar análises" }).fill("inexistente");
  await expect(page.getByRole("heading", { name: "Nenhuma análise encontrada" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  if (testInfo.project.name === "mobile")
    await page.getByRole("button", { name: "Abrir navegação" }).click();
  await page.getByRole("button", { name: "Como funciona", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Conheça os números da operação" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("login e entrada explícita no modo demonstração", async ({ page }, testInfo) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Bem-vindo ao seu radar." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar no workspace" })).toBeDisabled();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({
    path: `test-results/login-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "Explorar demonstração" }).click();
  await expect(
    page.getByRole("heading", { name: "Cada imóvel, uma decisão mais clara." }),
  ).toBeVisible();
});

test("dados locais inválidos são preservados até a restauração confirmada", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Cada imóvel, uma decisão mais clara." }),
  ).toBeVisible();
  await page.evaluate(() =>
    localStorage.setItem("flipradar:analyses:v1", "dados fictícios danificados"),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Não foi possível carregar os dados" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restaurar demonstração", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Não foi possível carregar os dados" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restaurar demonstração", exact: true }).click();
  await page.getByRole("button", { name: "Substituir dados locais", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Cada imóvel, uma decisão mais clara." }),
  ).toBeVisible();
});
