import type { AnalysisInput } from "@/types/analysis";

// Independent test oracle: integer cents, no production engine or Decimal.js.
// Fixtures use percentage inputs with at most two decimal places.
const cents = (value: number) => BigInt(Math.round(value * 100));
const amount = (value: bigint) => Number(value) / 100;
const percentage = (value: bigint, rate: number) =>
  (value * BigInt(Math.round(rate * 100)) + 5_000n) / 10_000n;

export function financialOracle(input: AnalysisInput) {
  const acquisition = [
    input.purchasePrice,
    input.itbi,
    input.registry,
    input.advisory,
    input.acquisitionOther,
  ].reduce((sum, value) => sum + cents(value), 0n);
  const contingency = percentage(cents(input.renovation), input.contingencyPercent);
  const renovation =
    cents(input.renovation) + contingency + cents(input.furniture) + cents(input.renovationOther);
  const holding =
    [
      input.condoMonthly,
      input.iptuMonthly,
      input.utilitiesMonthly,
      input.holdingOtherMonthly,
    ].reduce((sum, value) => sum + cents(value), 0n) * BigInt(input.months);
  const brokerage = percentage(cents(input.resalePrice), input.brokeragePercent);
  const saleCosts = brokerage + cents(input.saleOther) + cents(input.saleTaxes);
  const investment = acquisition + renovation + holding;
  const capitalRequired = investment + saleCosts;
  const profit = cents(input.resalePrice) - capitalRequired;
  const roi = capitalRequired > 0n ? (Number(profit) / Number(capitalRequired)) * 100 : null;
  const annualized =
    roi !== null && input.months > 0 ? ((1 + roi / 100) ** (12 / input.months) - 1) * 100 : null;
  return {
    acquisition: amount(acquisition),
    contingency: amount(contingency),
    renovation: amount(renovation),
    holding: amount(holding),
    brokerage: amount(brokerage),
    saleCosts: amount(saleCosts),
    investment: amount(investment),
    capitalRequired: amount(capitalRequired),
    profit: amount(profit),
    roi,
    margin:
      input.resalePrice > 0 ? (Number(profit) / Number(cents(input.resalePrice))) * 100 : null,
    annualizedRoi: annualized !== null && Number.isFinite(annualized) ? annualized : null,
  };
}

// Binary-search the last feasible cent, rather than reusing the inverse formula.
export function maximumPurchaseOracle(input: AnalysisInput, target: number) {
  const capitalWithoutPurchase =
    cents(financialOracle(input).capitalRequired) - cents(input.purchasePrice);
  const resale = cents(input.resalePrice);
  const targetBasisPoints = BigInt(Math.round(target * 100));
  const meetsTarget = (purchase: bigint) => {
    const capital = purchase + capitalWithoutPurchase;
    return (resale - capital) * 10_000n >= capital * targetBasisPoints;
  };
  if (!meetsTarget(0n)) return null;
  let low = 0n,
    high = resale + 1n;
  while (low + 1n < high) {
    const middle = (low + high) / 2n;
    if (meetsTarget(middle)) low = middle;
    else high = middle;
  }
  return low + capitalWithoutPurchase > 0n ? amount(low) : null;
}
