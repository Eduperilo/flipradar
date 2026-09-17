import Decimal from "decimal.js";

import type {
  AggregateMetrics,
  Analysis,
  AnalysisInput,
  AnalysisResult,
  ScenarioAdjustment,
  ScenarioAssumptions,
  ScenarioResult,
  SensitivityCell,
} from "@/types/analysis";

// Isolated precision configuration prevents other modules from changing the engine.
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
const HUNDRED = new D(100);
const monetaryKeys = [
  "askingPrice",
  "purchasePrice",
  "itbi",
  "registry",
  "advisory",
  "acquisitionOther",
  "renovation",
  "furniture",
  "renovationOther",
  "condoMonthly",
  "iptuMonthly",
  "utilitiesMonthly",
  "holdingOtherMonthly",
  "resalePrice",
  "saleOther",
  "saleTaxes",
] as const satisfies readonly (keyof AnalysisInput)[];

function cents(value: Decimal.Value): Decimal {
  return new D(value).toDecimalPlaces(2);
}

function sum(...values: Decimal.Value[]): Decimal {
  return values.reduce<Decimal>((total, value) => total.plus(value), new D(0));
}

function validateFinancialInput(input: AnalysisInput): void {
  for (const key of [
    ...monetaryKeys,
    "area",
    "months",
    "contingencyPercent",
    "brokeragePercent",
  ] as const) {
    const value = input[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > Number.MAX_SAFE_INTEGER
    ) {
      throw new RangeError(
        `Valor financeiro inválido: ${key}. Use um número finito e não negativo.`,
      );
    }
  }
  if (!Number.isInteger(input.months)) {
    throw new RangeError("O prazo deve ser um número inteiro de meses.");
  }
  if (input.brokeragePercent > 100 || input.contingencyPercent > 100) {
    throw new RangeError("Os percentuais de corretagem e imprevistos devem ser de até 100%.");
  }
}

/**
 * Investment excludes selling expenses; the conservative capital budget includes
 * them and is the denominator of ROI. Each monetary line is rounded to cents.
 * Zero denominators and mathematically invalid annualization return null.
 */
export function calculateAnalysis(input: AnalysisInput): AnalysisResult {
  validateFinancialInput(input);

  const acquisition = sum(
    cents(input.purchasePrice),
    cents(input.itbi),
    cents(input.registry),
    cents(input.advisory),
    cents(input.acquisitionOther),
  );
  const renovationBase = cents(input.renovation);
  const contingency = cents(renovationBase.times(input.contingencyPercent).div(HUNDRED));
  const renovation = sum(
    renovationBase,
    contingency,
    cents(input.furniture),
    cents(input.renovationOther),
  );
  const monthlyHolding = sum(
    cents(input.condoMonthly),
    cents(input.iptuMonthly),
    cents(input.utilitiesMonthly),
    cents(input.holdingOtherMonthly),
  );
  const holding = monthlyHolding.times(input.months);
  const resale = cents(input.resalePrice);
  const brokerage = cents(resale.times(input.brokeragePercent).div(HUNDRED));
  const fixedSaleCosts = sum(cents(input.saleOther), cents(input.saleTaxes));
  const saleCosts = brokerage.plus(fixedSaleCosts);
  const investment = sum(acquisition, renovation, holding);
  const capitalRequired = investment.plus(saleCosts);
  const profit = resale.minus(investment).minus(saleCosts);
  const roiDecimal = capitalRequired.gt(0) ? profit.div(capitalRequired) : null;
  const growthFactor = roiDecimal?.plus(1) ?? null;
  // A negative growth factor has no generally defined real fractional power.
  const annualized =
    growthFactor !== null && growthFactor.gte(0) && input.months > 0
      ? growthFactor.pow(new D(12).div(input.months)).minus(1).times(HUNDRED).toNumber()
      : null;
  const netResaleShare = new D(1).minus(new D(input.brokeragePercent).div(HUNDRED));
  // For integer resale cents n and fixed cost cents C, half-up brokerage
  // rounding means n - round(n * rate) >= C iff n * (1 - rate) > C - 0.5.
  // This discrete inverse finds the minimum cent, even for rates near 100%.
  const breakEven = netResaleShare.gt(0)
    ? D.max(
        0,
        investment.plus(fixedSaleCosts).times(100).minus("0.5").div(netResaleShare).floor().plus(1),
      )
        .div(100)
        .toNumber()
    : null;

  return {
    acquisition: acquisition.toNumber(),
    renovation: renovation.toNumber(),
    contingency: contingency.toNumber(),
    holding: holding.toNumber(),
    brokerage: brokerage.toNumber(),
    saleCosts: saleCosts.toNumber(),
    investment: investment.toNumber(),
    profit: profit.toNumber(),
    roi: roiDecimal?.times(HUNDRED).toNumber() ?? null,
    margin: resale.gt(0) ? profit.div(resale).times(HUNDRED).toNumber() : null,
    annualizedRoi: annualized !== null && Number.isFinite(annualized) ? annualized : null,
    breakEven,
    capitalRequired: capitalRequired.toNumber(),
  };
}

/**
 * Solves R = (purchasePrice + otherCapital) × (1 + targetROI).
 * Other capital includes selling expenses as well as other investment costs.
 * Acquisition charges remain fixed BRL amounts. Round down so the purchase
 * price cannot exceed the requested return threshold through cent rounding.
 */
export function maxPurchasePrice(input: AnalysisInput, targetRoi: number): number | null {
  if (!Number.isFinite(targetRoi) || targetRoi < 0) return null;
  const result = calculateAnalysis(input);
  const otherCapital = new D(result.capitalRequired).minus(cents(input.purchasePrice));
  const targetMultiplier = new D(1).plus(new D(targetRoi).div(HUNDRED));
  const maximum = cents(input.resalePrice).div(targetMultiplier).minus(otherCapital);
  // A nonpositive feasible capital makes ROI undefined, not a valid target.
  if (maximum.lt(0) || maximum.plus(otherCapital).lte(0)) return null;
  const roundedMaximum = maximum.toDecimalPlaces(2, Decimal.ROUND_FLOOR);
  if (roundedMaximum.plus(otherCapital).lte(0)) return null;
  return roundedMaximum.toNumber();
}

function adjustedInput(input: AnalysisInput, adjustment: ScenarioAdjustment): AnalysisInput {
  for (const key of ["resalePercent", "renovationPercent"] as const) {
    if (!Number.isFinite(adjustment[key]) || adjustment[key] < -100 || adjustment[key] > 1_000) {
      throw new RangeError(`Premissa inválida: ${key}. Use uma variação entre -100% e 1.000%.`);
    }
  }
  if (!Number.isInteger(adjustment.monthsDelta) || Math.abs(adjustment.monthsDelta) > 600) {
    throw new RangeError("A variação do prazo deve ser um número inteiro entre -600 e 600 meses.");
  }
  return {
    ...input,
    resalePrice: cents(
      new D(input.resalePrice).times(new D(1).plus(new D(adjustment.resalePercent).div(HUNDRED))),
    ).toNumber(),
    renovation: cents(
      new D(input.renovation).times(
        new D(1).plus(new D(adjustment.renovationPercent).div(HUNDRED)),
      ),
    ).toNumber(),
    months: Math.max(1, input.months + adjustment.monthsDelta),
  };
}

export function calculateScenarios(
  input: AnalysisInput,
  assumptions: ScenarioAssumptions,
): ScenarioResult[] {
  const base = calculateAnalysis(input);
  const conservative = adjustedInput(input, assumptions.conservative);
  const optimistic = adjustedInput(input, assumptions.optimistic);
  return [
    {
      key: "conservative",
      label: "Conservador",
      input: conservative,
      result: calculateAnalysis(conservative),
    },
    { key: "base", label: "Base", input: { ...input }, result: base },
    {
      key: "optimistic",
      label: "Otimista",
      input: optimistic,
      result: calculateAnalysis(optimistic),
    },
  ];
}

/** Row-major matrix: renovation rows (0, 10, 20) × resale columns (-10..10). */
export function sensitivityMatrix(input: AnalysisInput): SensitivityCell[] {
  validateFinancialInput(input);
  return [0, 10, 20].flatMap((renovationPercent) =>
    [-10, -5, 0, 5, 10].map((resalePercent) => {
      const adjusted = adjustedInput(input, { renovationPercent, resalePercent, monthsDelta: 0 });
      // Sensitivity only changes price and renovation; preserve the base term.
      adjusted.months = input.months;
      return { renovationPercent, resalePercent, result: calculateAnalysis(adjusted) };
    }),
  );
}

export function aggregateAnalyses(analyses: Analysis[]): AggregateMetrics {
  const results = analyses.map((analysis) => calculateAnalysis(analysis.input));
  const roiValues = results.flatMap((result) => (result.roi === null ? [] : [result.roi]));
  const marginValues = results.flatMap((result) => (result.margin === null ? [] : [result.margin]));
  return {
    count: analyses.length,
    capital: sum(...results.map((result) => result.capitalRequired)).toNumber(),
    profit: sum(...results.map((result) => result.profit)).toNumber(),
    averageRoi:
      roiValues.length > 0
        ? sum(...roiValues)
            .div(roiValues.length)
            .toNumber()
        : null,
    averageMargin:
      marginValues.length > 0
        ? sum(...marginValues)
            .div(marginValues.length)
            .toNumber()
        : null,
    averageMonths:
      analyses.length > 0
        ? sum(...analyses.map((analysis) => analysis.input.months))
            .div(analyses.length)
            .toNumber()
        : null,
  };
}
