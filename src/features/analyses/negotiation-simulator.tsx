"use client";

import { useMemo, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { calculateAnalysis, maxPurchasePrice } from "@/calculations/finance";
import { formatCurrency, formatPercent } from "@/lib/format";
import type { Analysis, AnalysisInput, AnalysisResult } from "@/types/analysis";

const fields: Array<{ key: keyof AnalysisInput; label: string; suffix?: string; step?: string }> = [
  { key: "purchasePrice", label: "Preço de compra", step: "0.01" },
  { key: "renovation", label: "Reforma base", step: "0.01" },
  { key: "months", label: "Prazo", suffix: "meses", step: "1" },
  { key: "resalePrice", label: "Preço de revenda", step: "0.01" },
  { key: "brokeragePercent", label: "Corretagem", suffix: "%", step: "0.1" },
];

function signedCurrency(value: number) {
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatCurrency(Math.abs(value), true)}`;
}

function signedPoints(value: number | null) {
  if (value === null) return "—";
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatPercent(Math.abs(value))} p.p.`;
}

function metrics(result: AnalysisResult) {
  return [
    {
      label: "Capital necessário",
      value: formatCurrency(result.capitalRequired),
      raw: result.capitalRequired,
      kind: "money",
    },
    { label: "Lucro", value: formatCurrency(result.profit), raw: result.profit, kind: "money" },
    { label: "ROI", value: formatPercent(result.roi), raw: result.roi, kind: "percent" },
    {
      label: "ROI anualizado",
      value: formatPercent(result.annualizedRoi),
      raw: result.annualizedRoi,
      kind: "percent",
    },
    { label: "Margem", value: formatPercent(result.margin), raw: result.margin, kind: "percent" },
    {
      label: "Break-even",
      value: result.breakEven === null ? "—" : formatCurrency(result.breakEven, true),
      raw: result.breakEven,
      kind: "money",
    },
  ] as const;
}

export function NegotiationSimulator({ analysis }: { analysis: Analysis }) {
  const [draft, setDraft] = useState(() => ({
    purchasePrice: analysis.input.purchasePrice,
    renovation: analysis.input.renovation,
    months: analysis.input.months,
    resalePrice: analysis.input.resalePrice,
    brokeragePercent: analysis.input.brokeragePercent,
  }));
  const [target, setTarget] = useState(20);
  const simulationInput = useMemo(() => ({ ...analysis.input, ...draft }), [analysis.input, draft]);
  const current = calculateAnalysis(analysis.input);
  const simulated = calculateAnalysis(simulationInput);
  const currentMetrics = metrics(current);
  const simulatedMetrics = metrics(simulated);
  const maximum = maxPurchasePrice(simulationInput, target);
  const restore = () =>
    setDraft({
      purchasePrice: analysis.input.purchasePrice,
      renovation: analysis.input.renovation,
      months: analysis.input.months,
      resalePrice: analysis.input.resalePrice,
      brokeragePercent: analysis.input.brokeragePercent,
    });
  return (
    <section className="card simulator-card" id="simulador">
      <div className="section-heading">
        <div>
          <span className="eyebrow">WHAT-IF</span>
          <h2>Simular negociação</h2>
          <p>Teste outros valores sem alterar a análise salva.</p>
        </div>
        <button className="button button-secondary button-small" type="button" onClick={restore}>
          <RotateCcw size={14} />
          Restaurar valores
        </button>
      </div>
      <div className="simulator-layout">
        <div className="simulator-fields">
          {fields.map((field) => (
            <label className="field" key={field.key}>
              <span className="field-label">{field.label}</span>
              <span className="simulator-input">
                <input
                  className="input"
                  aria-label={`Simulação: ${field.label}`}
                  type="number"
                  min={field.key === "months" ? 1 : 0}
                  max={field.key === "brokeragePercent" ? 99.99 : undefined}
                  step={field.step}
                  value={draft[field.key as keyof typeof draft]}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, [field.key]: Number(event.target.value) }))
                  }
                />
                {field.suffix && <span>{field.suffix}</span>}
              </span>
            </label>
          ))}
          <label className="field">
            <span className="field-label">ROI alvo</span>
            <span className="simulator-input">
              <input
                className="input"
                aria-label="Simulação: ROI alvo"
                type="number"
                min="0"
                max="10000"
                step="0.1"
                value={target}
                onChange={(event) => setTarget(Number(event.target.value))}
              />
              <span>%</span>
            </span>
          </label>
          <div className="simulator-maximum">
            <SlidersHorizontal size={17} />
            <span>Compra máxima na simulação</span>
            <strong>{maximum === null ? "Sem preço viável" : formatCurrency(maximum, true)}</strong>
          </div>
        </div>
        <div
          className="simulator-results"
          aria-label="Comparação entre os valores atuais e a simulação"
          aria-live="polite"
          tabIndex={0}
        >
          <div className="simulator-head">
            <span>Métrica</span>
            <span>Atual</span>
            <span>Simulação</span>
            <span>Diferença</span>
          </div>
          {simulatedMetrics.map((item, index) => {
            const before = currentMetrics[index];
            const delta = item.raw === null || before.raw === null ? null : item.raw - before.raw;
            return (
              <div className="simulator-row" key={item.label}>
                <strong>{item.label}</strong>
                <span>{before.value}</span>
                <span>{item.value}</span>
                <span
                  className={delta !== null && delta < 0 ? "negative-number" : "positive-number"}
                >
                  {item.kind === "money" && delta !== null
                    ? signedCurrency(delta)
                    : signedPoints(delta)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <p className="chart-footnote">
        A simulação usa o mesmo motor financeiro da análise. Nenhum valor é salvo automaticamente.
      </p>
    </section>
  );
}
