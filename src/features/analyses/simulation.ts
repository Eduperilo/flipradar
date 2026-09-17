import { z } from "zod";
import { analysisInputSchema } from "@/features/analyses/schema";
import type { AnalysisInput } from "@/types/analysis";

export const simulationFieldKeys = [
  "purchasePrice",
  "renovation",
  "months",
  "resalePrice",
  "brokeragePercent",
] as const;

export type SimulationField = (typeof simulationFieldKeys)[number];
export type SimulationDraft = Record<SimulationField, string>;
export type SimulationErrors = Partial<Record<SimulationField | "target", string>>;

const simulationSchema = z.object({
  purchasePrice: analysisInputSchema.shape.purchasePrice,
  renovation: analysisInputSchema.shape.renovation,
  months: analysisInputSchema.shape.months,
  resalePrice: analysisInputSchema.shape.resalePrice,
  brokeragePercent: analysisInputSchema.shape.brokeragePercent,
  target: z
    .number({ error: "Informe um ROI alvo válido." })
    .finite("Informe um ROI alvo válido.")
    .min(0, "O ROI alvo não pode ser negativo.")
    .max(10_000, "O ROI alvo deve ser de até 10.000%."),
});

function parseNumber(value: string): number {
  if (!value.trim()) return Number.NaN;
  return Number(value.replace(",", "."));
}

export function simulationDraftFrom(input: AnalysisInput): SimulationDraft {
  return {
    purchasePrice: String(input.purchasePrice),
    renovation: String(input.renovation),
    months: String(input.months),
    resalePrice: String(input.resalePrice),
    brokeragePercent: String(input.brokeragePercent),
  };
}

export function parseSimulationDraft(
  base: AnalysisInput,
  draft: SimulationDraft,
  targetDraft: string,
):
  | { success: true; input: AnalysisInput; target: number }
  | { success: false; errors: SimulationErrors } {
  const parsed = simulationSchema.safeParse({
    purchasePrice: parseNumber(draft.purchasePrice),
    renovation: parseNumber(draft.renovation),
    months: parseNumber(draft.months),
    resalePrice: parseNumber(draft.resalePrice),
    brokeragePercent: parseNumber(draft.brokeragePercent),
    target: parseNumber(targetDraft),
  });
  if (!parsed.success) {
    const errors: SimulationErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof SimulationErrors;
      if (field && !errors[field]) errors[field] = issue.message;
    }
    return { success: false, errors };
  }
  const { target, ...values } = parsed.data;
  return { success: true, input: { ...base, ...values }, target };
}
