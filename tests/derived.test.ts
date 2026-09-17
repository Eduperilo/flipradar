import { describe, expect, it } from "vitest";
import { calculateAnalysis } from "@/calculations/finance";
import { derivedMetrics } from "@/calculations/derived";
import { demoAnalysis } from "@/lib/demo-data";

describe("métricas derivadas", () => {
  it("calcula desconto, valores por m² e diferenças sem alterar o motor", () => {
    const result = calculateAnalysis(demoAnalysis.input);
    const metrics = derivedMetrics(demoAnalysis.input, result, 199_866.66);
    expect(metrics.askingDiscount).toBeCloseTo(6.521739, 5);
    expect(metrics.purchasePerSquareMeter).toBeCloseTo(
      demoAnalysis.input.purchasePrice / demoAnalysis.input.area,
    );
    expect(metrics.renovationPerSquareMeter).toBeCloseTo(
      result.renovation / demoAnalysis.input.area,
    );
    expect(metrics.resalePerSquareMeter).toBeCloseTo(
      demoAnalysis.input.resalePrice / demoAnalysis.input.area,
    );
    expect(metrics.purchaseToResaleGain).toBe(105_000);
    expect(metrics.purchaseToBreakEven).toBeCloseTo(64_361.7);
    expect(metrics.purchaseToMaximum).toBeCloseTo(-15_133.34);
  });

  it("retorna null para denominadores inválidos", () => {
    const input = { ...demoAnalysis.input, area: 0, askingPrice: 0 };
    const result = calculateAnalysis(input);
    const metrics = derivedMetrics(input, result);
    expect(metrics.askingDiscount).toBeNull();
    expect(metrics.purchasePerSquareMeter).toBeNull();
    expect(metrics.renovationPerSquareMeter).toBeNull();
    expect(metrics.resalePerSquareMeter).toBeNull();
    expect(metrics.purchaseToMaximum).toBeNull();
  });
});
