import { describe, expect, it } from "vitest";
import { demoAnalysis } from "@/lib/demo-data";
import { parseSimulationDraft, simulationDraftFrom } from "@/features/analyses/simulation";

describe("draft do simulador", () => {
  it.each([
    ["purchasePrice", "", "Informe um valor numérico válido."],
    ["renovation", "-1", "O valor não pode ser negativo."],
    ["purchasePrice", "não é número", "Informe um valor numérico válido."],
    ["months", "1.5", "Use um número inteiro de meses."],
    ["brokeragePercent", "100", "A corretagem deve ser menor que 100%."],
  ] as const)(
    "mantém %s=%s como estado inválido sem produzir input financeiro",
    (field, value, message) => {
      const draft = { ...simulationDraftFrom(demoAnalysis.input), [field]: value };
      const parsed = parseSimulationDraft(demoAnalysis.input, draft, "20");
      expect(parsed.success).toBe(false);
      if (!parsed.success) expect(parsed.errors[field]).toBe(message);
    },
  );

  it("trata ROI alvo vazio e não finito sem produzir cálculo", () => {
    const draft = simulationDraftFrom(demoAnalysis.input);
    for (const target of ["", "NaN", "Infinity"]) {
      const parsed = parseSimulationDraft(demoAnalysis.input, draft, target);
      expect(parsed.success).toBe(false);
      if (!parsed.success) expect(parsed.errors.target).toBeTruthy();
    }
  });

  it("volta a produzir o input somente quando todos os campos são válidos", () => {
    const parsed = parseSimulationDraft(
      demoAnalysis.input,
      { ...simulationDraftFrom(demoAnalysis.input), purchasePrice: "199866,66", months: "7" },
      "20",
    );
    expect(parsed).toMatchObject({
      success: true,
      input: { purchasePrice: 199_866.66, months: 7 },
      target: 20,
    });
  });
});
