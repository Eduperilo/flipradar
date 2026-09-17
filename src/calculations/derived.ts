import type { AnalysisInput, AnalysisResult } from "@/types/analysis";

function safeRatio(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return numerator / denominator;
}

export function derivedMetrics(
  input: AnalysisInput,
  result: AnalysisResult,
  maximumPurchase: number | null = null,
) {
  const discountRatio = safeRatio(input.askingPrice - input.purchasePrice, input.askingPrice);
  return {
    askingDiscount: discountRatio === null ? null : discountRatio * 100,
    purchasePerSquareMeter: safeRatio(input.purchasePrice, input.area),
    renovationPerSquareMeter: safeRatio(result.renovation, input.area),
    resalePerSquareMeter: safeRatio(input.resalePrice, input.area),
    purchaseToResaleGain: input.resalePrice - input.purchasePrice,
    purchaseToBreakEven: result.breakEven === null ? null : result.breakEven - input.purchasePrice,
    purchaseToMaximum: maximumPurchase === null ? null : maximumPurchase - input.purchasePrice,
  };
}
