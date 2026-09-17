"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, GitCompareArrows, Target } from "lucide-react";
import { calculateAnalysis, maxPurchasePrice } from "@/calculations/finance";
import { derivedMetrics } from "@/calculations/derived";
import { useAnalyses } from "@/components/analysis-provider";
import { DataErrorState } from "@/components/data-error-state";
import { LoadingState, PageHeading } from "@/components/ui";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import type { Analysis } from "@/types/analysis";

const rows: Array<{
  label: string;
  value: (analysis: Analysis, target: number) => string;
}> = [
  { label: "Cidade", value: (a) => a.input.city },
  { label: "Bairro", value: (a) => a.input.neighborhood },
  { label: "Tipo", value: (a) => a.input.propertyType },
  { label: "Área", value: (a) => `${formatNumber(a.input.area)} m²` },
  { label: "Preço anunciado", value: (a) => formatCurrency(a.input.askingPrice, true) },
  { label: "Preço de compra", value: (a) => formatCurrency(a.input.purchasePrice, true) },
  {
    label: "Desconto sobre anúncio",
    value: (a) => formatPercent(derivedMetrics(a.input, calculateAnalysis(a.input)).askingDiscount),
  },
  {
    label: "Compra por m²",
    value: (a) =>
      formatCurrency(
        derivedMetrics(a.input, calculateAnalysis(a.input)).purchasePerSquareMeter ?? 0,
        true,
      ),
  },
  { label: "Reforma total", value: (a) => formatCurrency(calculateAnalysis(a.input).renovation) },
  {
    label: "Reforma por m²",
    value: (a) =>
      formatCurrency(
        derivedMetrics(a.input, calculateAnalysis(a.input)).renovationPerSquareMeter ?? 0,
        true,
      ),
  },
  { label: "Prazo", value: (a) => `${a.input.months} meses` },
  { label: "Preço de revenda", value: (a) => formatCurrency(a.input.resalePrice, true) },
  {
    label: "Revenda por m²",
    value: (a) =>
      formatCurrency(
        derivedMetrics(a.input, calculateAnalysis(a.input)).resalePerSquareMeter ?? 0,
        true,
      ),
  },
  { label: "Investimento", value: (a) => formatCurrency(calculateAnalysis(a.input).investment) },
  { label: "Custos da venda", value: (a) => formatCurrency(calculateAnalysis(a.input).saleCosts) },
  {
    label: "Capital necessário",
    value: (a) => formatCurrency(calculateAnalysis(a.input).capitalRequired),
  },
  { label: "Lucro", value: (a) => formatCurrency(calculateAnalysis(a.input).profit) },
  { label: "ROI", value: (a) => formatPercent(calculateAnalysis(a.input).roi) },
  {
    label: "ROI anualizado",
    value: (a) => formatPercent(calculateAnalysis(a.input).annualizedRoi),
  },
  { label: "Margem", value: (a) => formatPercent(calculateAnalysis(a.input).margin) },
  {
    label: "Break-even",
    value: (a) => {
      const value = calculateAnalysis(a.input).breakEven;
      return value === null ? "Não definido" : formatCurrency(value, true);
    },
  },
  {
    label: "Compra máxima para o ROI alvo",
    value: (a, target) => {
      const value = maxPurchasePrice(a.input, target);
      return value === null ? "Sem preço viável" : formatCurrency(value, true);
    },
  },
];

export function ComparisonView() {
  const { analyses, loading, error } = useAnalyses();
  const [selected, setSelected] = useState<string[] | null>(null);
  const [target, setTarget] = useState(20);
  const [sort, setSort] = useState("selected");
  const selectedIds = selected ?? analyses.slice(0, 4).map((analysis) => analysis.id);
  const compared = (() => {
    const items = analyses.filter((analysis) => selectedIds.includes(analysis.id));
    if (sort === "roi")
      return items.sort(
        (a, b) =>
          (calculateAnalysis(b.input).roi ?? -Infinity) -
          (calculateAnalysis(a.input).roi ?? -Infinity),
      );
    if (sort === "profit")
      return items.sort(
        (a, b) => calculateAnalysis(b.input).profit - calculateAnalysis(a.input).profit,
      );
    if (sort === "capital")
      return items.sort(
        (a, b) =>
          calculateAnalysis(a.input).capitalRequired - calculateAnalysis(b.input).capitalRequired,
      );
    return items;
  })();
  if (loading) return <LoadingState />;
  if (error) return <DataErrorState message={error} />;
  return (
    <>
      <PageHeading
        eyebrow="DECISÃO LADO A LADO"
        title="Comparar oportunidades"
        description="Escolha de duas a quatro análises e leia capital, retorno e prazo sob o mesmo critério."
      />
      <section className="card comparison-controls">
        <div className="comparison-picker" aria-label="Selecionar oportunidades">
          {analyses.map((analysis) => {
            const checked = selectedIds.includes(analysis.id);
            return (
              <label className={`comparison-option ${checked ? "selected" : ""}`} key={analysis.id}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && selectedIds.length >= 4}
                  onChange={() =>
                    setSelected(
                      checked
                        ? selectedIds.filter((id) => id !== analysis.id)
                        : [...selectedIds, analysis.id],
                    )
                  }
                />
                <span>
                  <strong>{analysis.input.name}</strong>
                  <small>{analysis.input.city}</small>
                </span>
              </label>
            );
          })}
        </div>
        <div className="comparison-settings">
          <label className="field">
            <span className="field-label">ROI alvo comum</span>
            <span className="target-input">
              <input
                className="input"
                aria-label="ROI alvo comum"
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
          <label className="field">
            <span className="field-label">Ordenar oportunidades</span>
            <select
              className="input"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="selected">Seleção</option>
              <option value="roi">Maior ROI</option>
              <option value="profit">Maior lucro</option>
              <option value="capital">Menor capital</option>
            </select>
          </label>
        </div>
      </section>
      {compared.length < 2 ? (
        <section className="card comparison-empty">
          <GitCompareArrows size={30} />
          <h2>Selecione pelo menos duas oportunidades</h2>
          <p>A comparação aceita até quatro análises e não altera seus dados.</p>
          {analyses.length < 2 && (
            <Link href="/analises/nova" className="button button-primary">
              Criar outra análise
            </Link>
          )}
        </section>
      ) : (
        <>
          <section className="comparison-visuals" aria-label="Resumo visual da comparação">
            {compared.map((analysis) => {
              const result = calculateAnalysis(analysis.input);
              return (
                <article className="card comparison-summary" key={analysis.id}>
                  <span className="eyebrow">{analysis.input.city}</span>
                  <h2>{analysis.input.name}</h2>
                  <dl>
                    <div>
                      <dt>Capital</dt>
                      <dd>{formatCurrency(result.capitalRequired)}</dd>
                    </div>
                    <div>
                      <dt>Lucro</dt>
                      <dd>{formatCurrency(result.profit)}</dd>
                    </div>
                    <div>
                      <dt>ROI</dt>
                      <dd>{formatPercent(result.roi)}</dd>
                    </div>
                    <div>
                      <dt>Prazo</dt>
                      <dd>{analysis.input.months} meses</dd>
                    </div>
                  </dl>
                  <Link className="text-link" href={`/analises/${analysis.id}`}>
                    Abrir análise <ArrowUpRight size={14} />
                  </Link>
                </article>
              );
            })}
          </section>
          <section className="card comparison-table-card">
            <div className="section-heading">
              <div>
                <h2>Tabela comparativa</h2>
                <p>
                  <Target size={14} /> Compra máxima calculada para ROI alvo de{" "}
                  {formatPercent(target)}.
                </p>
              </div>
            </div>
            <div
              className="table-scroll comparison-scroll"
              tabIndex={0}
              role="region"
              aria-label="Tabela comparativa com rolagem horizontal"
            >
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th scope="col">Métrica</th>
                    {compared.map((a) => (
                      <th scope="col" key={a.id}>
                        {a.input.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      {compared.map((a) => (
                        <td key={a.id}>{row.value(a, target)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
