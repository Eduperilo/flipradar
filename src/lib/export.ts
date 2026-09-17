import { calculateAnalysis } from "@/calculations/finance";
import type { Analysis } from "@/types/analysis";

function csvCell(value: string | number): string {
  const text = String(value);
  return /[;"\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function analysesCsv(analyses: Analysis[]): string {
  const header = [
    "Nome",
    "Cidade",
    "Bairro",
    "Área (m²)",
    "Preço anunciado",
    "Preço de compra",
    "Reforma total",
    "Prazo (meses)",
    "Preço de revenda",
    "Investimento",
    "Capital necessário",
    "Lucro",
    "ROI (%)",
    "Margem (%)",
    "Break-even",
    "Atualizado em",
  ];
  const rows = analyses.map((analysis) => {
    const result = calculateAnalysis(analysis.input);
    return [
      analysis.input.name,
      analysis.input.city,
      analysis.input.neighborhood,
      analysis.input.area,
      analysis.input.askingPrice,
      analysis.input.purchasePrice,
      result.renovation,
      analysis.input.months,
      analysis.input.resalePrice,
      result.investment,
      result.capitalRequired,
      result.profit,
      result.roi ?? "",
      result.margin ?? "",
      result.breakEven ?? "",
      analysis.updatedAt,
    ].map(csvCell);
  });
  return `\uFEFF${[header.map(csvCell), ...rows].map((row) => row.join(";")).join("\r\n")}`;
}

export function analysesBackup(analyses: Analysis[]): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), analyses }, null, 2);
}

export function downloadText(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
