"use client";
import Link from "next/link";
import { ArrowUpRight, Building2, MapPin } from "lucide-react";
import { calculateAnalysis } from "@/calculations/finance";
import { formatCurrency, formatPercent } from "@/lib/format";
import type { Analysis } from "@/types/analysis";
export function AnalysesTable({ analyses }: { analyses: Analysis[] }) {
  const rows = analyses.map((analysis) => ({
    analysis,
    result: calculateAnalysis(analysis.input),
  }));
  return (
    <>
      <div className="table-scroll analyses-table-scroll">
        <table className="analyses-table">
          <thead>
            <tr>
              <th scope="col">Oportunidade</th>
              <th scope="col">Investimento</th>
              <th scope="col">Lucro estimado</th>
              <th scope="col">ROI</th>
              <th scope="col">Prazo</th>
              <th scope="col">
                <span className="sr-only">Acessar análise</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ analysis, result }) => (
              <tr key={analysis.id}>
                <td>
                  <Link href={`/analises/${analysis.id}`} className="property-cell">
                    <span className="property-icon">
                      <Building2 size={22} strokeWidth={1.5} />
                    </span>
                    <span>
                      <strong>{analysis.input.name}</strong>
                      <span className="property-location">
                        <MapPin size={11} />
                        {analysis.input.neighborhood}, {analysis.input.city}
                        {analysis.isDemo && <span className="demo-label">Demo</span>}
                      </span>
                    </span>
                  </Link>
                </td>
                <td>{formatCurrency(result.investment)}</td>
                <td className={result.profit < 0 ? "negative-number" : "positive-number"}>
                  {formatCurrency(result.profit)}
                </td>
                <td>
                  <span className="roi-pill">{formatPercent(result.roi)}</span>
                </td>
                <td className="muted">{analysis.input.months} meses</td>
                <td>
                  <Link
                    href={`/analises/${analysis.id}`}
                    className="icon-button table-arrow"
                    aria-label={`Abrir ${analysis.input.name}`}
                  >
                    <ArrowUpRight size={18} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mobile-analysis-list">
        {rows.map(({ analysis, result }) => (
          <Link
            className="mobile-analysis-card"
            key={analysis.id}
            href={`/analises/${analysis.id}`}
            aria-label={`Abrir ${analysis.input.name}`}
          >
            <div className="mobile-analysis-title">
              <span className="property-icon">
                <Building2 size={22} strokeWidth={1.5} />
              </span>
              <div>
                <strong>{analysis.input.name}</strong>
                <span className="property-location">
                  {analysis.input.neighborhood}, {analysis.input.city}
                </span>
              </div>
              <ArrowUpRight size={17} />
            </div>
            <div className="mobile-analysis-metrics">
              <div>
                <span>Investimento</span>
                <strong>{formatCurrency(result.investment)}</strong>
              </div>
              <div>
                <span>Lucro estimado</span>
                <strong>{formatCurrency(result.profit)}</strong>
              </div>
              <div>
                <span>ROI</span>
                <strong>{formatPercent(result.roi)}</strong>
              </div>
              <div>
                <span>Prazo</span>
                <strong>{analysis.input.months} meses</strong>
              </div>
            </div>
            {analysis.isDemo && <span className="demo-label">Dados de demonstração</span>}
          </Link>
        ))}
      </div>
    </>
  );
}
