export const PROPERTY_TYPES = ["Apartamento", "Casa", "Studio", "Cobertura", "Outro"] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number];

export interface AnalysisInput {
  name: string;
  city: string;
  neighborhood: string;
  propertyType: PropertyType;
  area: number;
  askingPrice: number;
  purchasePrice: number;
  itbi: number;
  registry: number;
  advisory: number;
  acquisitionOther: number;
  renovation: number;
  contingencyPercent: number;
  furniture: number;
  renovationOther: number;
  months: number;
  condoMonthly: number;
  iptuMonthly: number;
  utilitiesMonthly: number;
  holdingOtherMonthly: number;
  resalePrice: number;
  brokeragePercent: number;
  saleOther: number;
  saleTaxes: number;
}

export interface ScenarioAdjustment {
  resalePercent: number;
  renovationPercent: number;
  monthsDelta: number;
}

export interface ScenarioAssumptions {
  conservative: ScenarioAdjustment;
  optimistic: ScenarioAdjustment;
}

export interface Analysis {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  input: AnalysisInput;
  assumptions: ScenarioAssumptions;
}

/** Monetary results are BRL amounts; percentages are percentage points. */
export interface AnalysisResult {
  acquisition: number;
  renovation: number;
  contingency: number;
  holding: number;
  brokerage: number;
  saleCosts: number;
  investment: number;
  profit: number;
  /** Profit / capitalRequired × 100; selling expenses are included. */
  roi: number | null;
  margin: number | null;
  annualizedRoi: number | null;
  breakEven: number | null;
  /** Conservative budget, including expenses paid when selling the property. */
  capitalRequired: number;
}

export type ScenarioKey = "conservative" | "base" | "optimistic";

export interface ScenarioResult {
  key: ScenarioKey;
  label: string;
  input: AnalysisInput;
  result: AnalysisResult;
}

export interface SensitivityCell {
  renovationPercent: number;
  resalePercent: number;
  result: AnalysisResult;
}

export interface AggregateMetrics {
  count: number;
  capital: number;
  profit: number;
  averageRoi: number | null;
  averageMargin: number | null;
  averageMonths: number | null;
}
