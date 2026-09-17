import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const [name, path] of [
  ["dashboard", "/dashboard"],
  ["formulário", "/analises/nova"],
  ["análise", "/analises/00000000-0000-4000-8000-000000000001"],
  ["login", "/login"],
  ["comparação", "/comparar"],
  ["recuperação", "/esqueci-senha"],
  ["redefinição", "/redefinir-senha"],
]) {
  test(`acessibilidade básica: ${name}`, async ({ page }) => {
    await page.goto(path);
    await expect(
      page
        .getByRole("heading", { level: 1 })
        .or(page.getByRole("heading", { name: "Bem-vindo ao seu radar." }))
        .first(),
    ).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(
      results.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
      })),
    ).toEqual([]);
  });
}
