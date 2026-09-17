import { describe, expect, it } from "vitest";
import { analysesBackup, analysesCsv } from "@/lib/export";
import { demoAnalysis } from "@/lib/demo-data";

describe("exportação da carteira", () => {
  it("gera CSV UTF-8 com resultados financeiros e separador amigável ao Excel", () => {
    const csv = analysesCsv([demoAnalysis]);
    expect(csv.startsWith("\uFEFFNome;Cidade;")).toBe(true);
    expect(csv).toContain("Apartamento Águas Claras");
    expect(csv).toContain("281800");
    expect(csv).toContain("38200");
    expect(csv.split("\r\n")).toHaveLength(2);
  });

  it("escapa texto no CSV e preserva dados e premissas no backup", () => {
    const analysis = {
      ...demoAnalysis,
      input: { ...demoAnalysis.input, name: 'Casa; "Centro"' },
    };
    expect(analysesCsv([analysis])).toContain('"Casa; ""Centro"""');
    expect(JSON.parse(analysesBackup([analysis]))).toMatchObject({
      version: 1,
      analyses: [{ input: { name: 'Casa; "Centro"' }, assumptions: analysis.assumptions }],
    });
  });
});
