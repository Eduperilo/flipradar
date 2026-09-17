import { describe, expect, it } from "vitest";

import { calculateAnalysis, maxPurchasePrice } from "@/calculations/finance";
import { blankAnalysisInput, demoAnalysis } from "@/lib/demo-data";
import type { AnalysisInput } from "@/types/analysis";

function smallOperation(purchasePrice: number, brokeragePercent: number): AnalysisInput {
  return {
    ...blankAnalysisInput,
    purchasePrice,
    brokeragePercent,
    contingencyPercent: 0,
    resalePrice: 100,
    months: 1,
  };
}

describe("invariantes financeiros em centavos", () => {
  it.each([
    { name: "demonstração", input: demoAnalysis.input },
    { name: "corretagem próxima do limite", input: smallOperation(1, 99.99) },
    { name: "corretagem inferior a meio centavo", input: smallOperation(0.01, 6) },
    { name: "corretagem de exatamente meio centavo", input: smallOperation(0.01, 50) },
    { name: "operação sem corretagem", input: smallOperation(10.03, 0) },
  ])("o break-even é o menor preço em centavos sem prejuízo: $name", ({ input }) => {
    const breakEven = calculateAnalysis(input).breakEven;
    expect(breakEven).not.toBeNull();
    expect(calculateAnalysis({ ...input, resalePrice: breakEven! }).profit).toBeGreaterThanOrEqual(
      0,
    );
    const previousCent = Number((breakEven! - 0.01).toFixed(2));
    expect(calculateAnalysis({ ...input, resalePrice: previousCent }).profit).toBeLessThan(0);
  });

  it("a compra máxima mantém o alvo e um centavo a mais o perde com custos fracionários", () => {
    for (const brokeragePercent of [0, 0.01, 6.5, 25]) {
      for (const target of [0, 17.35, 100]) {
        const input: AnalysisInput = {
          ...demoAnalysis.input,
          purchasePrice: 201_234.57,
          itbi: 4_021.13,
          registry: 1_732.87,
          renovation: 24_126.43,
          contingencyPercent: 12.35,
          condoMonthly: 576.89,
          resalePrice: 354_789.13,
          saleTaxes: 4_621.87,
          brokeragePercent,
        };
        const maximum = maxPurchasePrice(input, target);
        expect(maximum).not.toBeNull();
        const atMaximum = calculateAnalysis({ ...input, purchasePrice: maximum! });
        const aboveMaximum = calculateAnalysis({
          ...input,
          purchasePrice: Number((maximum! + 0.01).toFixed(2)),
        });
        expect(atMaximum.roi).toBeGreaterThanOrEqual(target);
        expect(aboveMaximum.roi).toBeLessThan(target);
      }
    }
  });
});
