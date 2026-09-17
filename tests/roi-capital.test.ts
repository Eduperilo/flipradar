import { describe, expect, it } from "vitest";
import {
  aggregateAnalyses,
  calculateAnalysis,
  calculateScenarios,
  maxPurchasePrice,
  sensitivityMatrix,
} from "@/calculations/finance";
import { demoAnalysis, blankAnalysisInput } from "@/lib/demo-data";
import { defaultAssumptions } from "@/features/analyses/schema";
import { financialOracle, maximumPurchaseOracle } from "./helpers/financial-oracle";

const demo = demoAnalysis.input;
function compare(input: typeof demo) {
  const actual = calculateAnalysis(input),
    expected = financialOracle(input);
  for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
    if (expected[key] === null) expect(actual[key], key).toBeNull();
    else expect(actual[key], key).toBeCloseTo(expected[key]!, 8);
  }
}

describe("ROI sobre todo o capital: verificação independente", () => {
  it("preserva os custos e compara a demonstração com um oráculo em centavos", () => {
    compare(demo);
    expect(calculateAnalysis(demo).roi).toBeCloseTo(13.555713271823988, 10);
    expect(calculateAnalysis(demo).annualizedRoi).toBeCloseTo(28.949000166727036, 10);
    expect(calculateAnalysis(demo).breakEven).toBe(279361.7);
  });
  it("define ROI com investimento zero e capital positivo devido à venda", () => {
    const result = calculateAnalysis({
      ...blankAnalysisInput,
      resalePrice: 100,
      brokeragePercent: 10,
    });
    expect(result.investment).toBe(0);
    expect(result.capitalRequired).toBe(10);
    expect(result.roi).toBe(900);
    expect(
      maxPurchasePrice({ ...blankAnalysisInput, resalePrice: 100, brokeragePercent: 10 }, 900),
    ).toBe(0);
  });
  it.each([0, 5, 10, 20, 50, 100, 1000])(
    "compra máxima para %s%% é o último centavo viável",
    (target) => {
      const maximum = maxPurchasePrice(demo, target);
      expect(maximum).toBe(maximumPurchaseOracle(demo, target));
      if (maximum !== null) {
        expect(financialOracle({ ...demo, purchasePrice: maximum }).roi).toBeGreaterThanOrEqual(
          target,
        );
        expect(
          financialOracle({ ...demo, purchasePrice: Number((maximum + 0.01).toFixed(2)) }).roi,
        ).toBeLessThan(target);
      }
    },
  );
  it.each([
    [0, 304000, 34500, 8],
    [1, 320000, 30000, 6],
    [2, 336000, 28500, 5],
  ])("cenário %s usa a mesma base de capital", (index, resalePrice, renovation, months) => {
    const input = { ...demo, resalePrice, renovation, months };
    const expected = financialOracle(input);
    const result = calculateScenarios(demo, defaultAssumptions)[index].result;
    expect(result.roi).toBeCloseTo(expected.roi!, 10);
    expect(result.annualizedRoi).toBeCloseTo(expected.annualizedRoi!, 10);
    compare(input);
  });
  it.each(
    [0, 10, 20].flatMap((renovationPercent) =>
      [-10, -5, 0, 5, 10].map((resalePercent) => ({ renovationPercent, resalePercent })),
    ),
  )(
    "sensibilidade reforma $renovationPercent / revenda $resalePercent",
    ({ renovationPercent, resalePercent }) => {
      const input = {
        ...demo,
        renovation: demo.renovation * (1 + renovationPercent / 100),
        resalePrice: demo.resalePrice * (1 + resalePercent / 100),
      };
      const expected = financialOracle(input);
      const result = sensitivityMatrix(demo).find(
        (cell) =>
          cell.renovationPercent === renovationPercent && cell.resalePercent === resalePercent,
      )!.result;
      expect(result.profit).toBe(expected.profit);
      expect(result.roi).toBeCloseTo(expected.roi!, 10);
    },
  );
  it("dashboard agrega média simples dos novos ROIs, incluindo prejuízo", () => {
    const inputs = [demo, { ...demo, resalePrice: 200000 }, { ...demo, saleTaxes: 5000 }];
    const expected = inputs.map(financialOracle);
    const result = aggregateAnalyses(
      inputs.map((input, index) => ({ ...demoAnalysis, id: String(index), input })),
    );
    expect(result.averageRoi).toBeCloseTo(
      expected.reduce((sum, item) => sum + item.roi!, 0) / 3,
      10,
    );
    expect(result.capital).toBe(expected.reduce((sum, item) => sum + item.capitalRequired, 0));
    expect(result.profit).toBe(expected.reduce((sum, item) => sum + item.profit, 0));
  });
});
