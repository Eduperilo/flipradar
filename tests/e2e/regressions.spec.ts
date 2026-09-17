import { test, expect, type Page } from "@playwright/test";
import { demoAnalysis } from "../../src/lib/demo-data";
import { financialOracle } from "../helpers/financial-oracle";

const demoPath = `/analises/${demoAnalysis.id}`;
const currency = (value: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
const percent = (value: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
    value,
  ) + "%";
async function fillRequired(page: Page) {
  for (const [key, value] of Object.entries({
    name: "QA regressão",
    city: "Brasília",
    neighborhood: "Teste",
    area: "75",
    purchasePrice: "200000",
    resalePrice: "300000",
  })) {
    await page.locator(`#analysis-${key}:visible`).fill(value);
  }
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (["warning", "error"].includes(message.type())) errors.push(message.text());
  });
  Object.assign(page, { qaErrors: errors });
});
test.afterEach(async ({ page }) => {
  expect((page as Page & { qaErrors: string[] }).qaErrors).toEqual([]);
});

for (const [field, value] of [
  ["months", "0"],
  ["months", "1.5"],
  ["brokeragePercent", "-1"],
  ["brokeragePercent", "100"],
  ["brokeragePercent", "101"],
]) {
  test(`primeiro clique valida e foca ${field}=${value}`, async ({ page }) => {
    await page.goto("/analises/nova");
    await fillRequired(page);
    const input = page.locator(`#analysis-${field}:visible`);
    await input.fill(value);
    await expect(input).toBeFocused();
    const before = await page.evaluate(() => localStorage.getItem("flipradar:analyses:v1"));
    await page.getByRole("button", { name: "Salvar análise", exact: true }).click();
    await expect(page.locator(".form-error-summary")).toBeVisible();
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    expect(await page.evaluate(() => localStorage.getItem("flipradar:analyses:v1"))).toBe(before);
  });
}

test("validação ao sair de um campo continua disponível", async ({ page }) => {
  await page.goto("/analises/nova");
  await fillRequired(page);
  await page.locator("#analysis-months:visible").fill("0");
  await page.locator("#analysis-condoMonthly:visible").focus();
  await expect(page.locator("#analysis-months-error:visible")).toHaveText(
    "O prazo mínimo é de 1 mês.",
  );
});

test("sidebar fechada sai do Tab e restaura foco ao fechar em 390 e 430", async ({ page }) => {
  for (const width of [390, 430]) {
    await page.setViewportSize({ width, height: 664 });
    await page.goto("/dashboard");
    const sidebar = page.locator(".sidebar"),
      trigger = page.getByRole("button", { name: "Abrir navegação", exact: true });
    await expect(sidebar).toHaveAttribute("inert", "");
    for (let n = 0; n < 16; n++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => !!document.activeElement?.closest(".sidebar"))).toBe(false);
    }
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(sidebar).not.toHaveAttribute("inert", "");
    await expect(sidebar.getByRole("link", { name: "FlipRadar, início" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(sidebar.getByRole("link", { name: "Visão geral", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sidebar).toHaveAttribute("inert", "");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.getByRole("button", { name: "Fechar navegação", exact: true }).click();
    await expect(trigger).toBeFocused();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(sidebar).not.toHaveAttribute("inert", "");
    await expect(sidebar.getByRole("link", { name: "Visão geral", exact: true })).toBeVisible();
  }
});

test("ROI do dashboard, detalhe, cenários e 15 células coincide com oráculo independente", async ({
  page,
}) => {
  const input = demoAnalysis.input,
    result = financialOracle(input);
  await page.goto("/dashboard");
  await expect(page.locator(".metrics-grid .metric-value").nth(3)).toHaveText(percent(result.roi!));
  await page.goto("/analises");
  await expect(page.locator(".analyses-table .roi-pill").first()).toHaveText(percent(result.roi!));
  await page.goto(demoPath);
  await expect(page.locator(".detail-metrics .metric-value").nth(2)).toHaveText(
    percent(result.roi!),
  );
  await expect(page.locator(".secondary-metrics strong").nth(1)).toHaveText(
    percent(result.annualizedRoi!),
  );
  for (const [key, resalePrice, renovation, months] of [
    ["conservative", 304000, 34500, 8],
    ["base", 320000, 30000, 6],
    ["optimistic", 336000, 28500, 5],
  ] as const) {
    const expected = financialOracle({ ...input, resalePrice, renovation, months });
    await expect(page.locator(`.scenario-${key} .scenario-metrics strong`).first()).toHaveText(
      percent(expected.roi!),
    );
  }
  let index = 0;
  for (const renovationPercent of [0, 10, 20])
    for (const resalePercent of [-10, -5, 0, 5, 10]) {
      const expected = financialOracle({
        ...input,
        renovation: input.renovation * (1 + renovationPercent / 100),
        resalePrice: input.resalePrice * (1 + resalePercent / 100),
      });
      const cell = page.locator(".sensitivity-table td").nth(index++);
      await expect(cell.locator("strong")).toHaveText(currency(expected.profit));
      await expect(cell.locator("span")).toHaveText(`${percent(expected.roi!)} ROI`);
    }
});

test("extremo aceito não alarga detalhe, dashboard ou lista", async ({ page }, testInfo) => {
  await page.goto("/analises/nova");
  await fillRequired(page);
  for (const [key, value] of Object.entries({
    purchasePrice: "0.01",
    resalePrice: "1000000000000",
    months: "1",
    brokeragePercent: "0",
    contingencyPercent: "0",
  })) {
    await page.locator(`#analysis-${key}:visible`).fill(value);
  }
  await page.getByRole("button", { name: "Salvar análise", exact: true }).click();
  await expect(page.locator(".detail-metrics")).toBeVisible();
  const detailUrl = page.url();
  for (const width of [1440, 390, 430]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 664 });
    for (const url of [detailUrl, "/dashboard", "/analises"]) {
      await page.goto(url);
      await expect(page.locator("h1:visible")).toBeVisible();
      await expect(page.locator(".loading-state")).toHaveCount(0);
      await noOverflow(page);
    }
    await page.goto(detailUrl);
    await expect(page.locator(".detail-metrics .metric-value").first()).toHaveText("R$ 0,01");
    await expect(page.locator(".secondary-metrics strong").nth(1)).toContainText("E");
    await expect(page.locator(".recharts-surface")).toHaveCount(2);
    expect(
      await page
        .locator(".sensitivity-table td")
        .evaluateAll((cells) => cells.every((cell) => cell.scrollWidth <= cell.clientWidth + 1)),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/extreme-${testInfo.project.name}-${width}.png`,
      fullPage: true,
    });
  }
});

test("lucro de um centavo preserva sinal e precisão no detalhe e dashboard", async ({ page }) => {
  await page.goto(demoPath);
  for (const [resale, expected] of [
    ["279361.69", "-R$ 0,01"],
    ["279361.71", "R$ 0,01"],
  ]) {
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await page.locator("#analysis-resalePrice:visible").fill(resale);
    await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(page.locator(".detail-metrics .metric-value").nth(1)).toHaveText(expected);
    await page.reload();
    await expect(page.locator(".detail-metrics .metric-value").nth(1)).toHaveText(expected);
    await page.goto("/dashboard");
    await expect(page.locator(".metrics-grid .metric-value").nth(2)).toHaveText(expected);
    await page.goto(demoPath);
  }
});
