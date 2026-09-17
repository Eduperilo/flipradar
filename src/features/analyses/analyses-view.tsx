"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  FileJson,
  FilterX,
  GitCompareArrows,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useAnalyses } from "@/components/analysis-provider";
import { AnalysesTable } from "@/components/analyses-table";
import { EmptyState, LoadingState, NewAnalysisButton, PageHeading } from "@/components/ui";
import { DataErrorState } from "@/components/data-error-state";
import { calculateAnalysis } from "@/calculations/finance";
import { analysesBackup, analysesCsv, downloadText } from "@/lib/export";

export function AnalysesView() {
  const { analyses, loading, error } = useAnalyses();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [city, setCity] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [profit, setProfit] = useState("");
  const [roi, setRoi] = useState("");
  const [capital, setCapital] = useState("");
  const [months, setMonths] = useState("");
  const [page, setPage] = useState(1);
  const [exported, setExported] = useState<string | null>(null);
  const pageSize = 10;
  const results = useMemo(
    () => new Map(analyses.map((analysis) => [analysis.id, calculateAnalysis(analysis.input)])),
    [analyses],
  );
  if (loading) return <LoadingState />;
  if (error) return <DataErrorState message={error} />;
  const normalized = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR");
  const cities = [...new Set(analyses.map((item) => item.input.city))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const neighborhoods = [...new Set(analyses.map((item) => item.input.neighborhood))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const filtered = analyses
    .filter((item) =>
      normalized(`${item.input.name} ${item.input.city} ${item.input.neighborhood}`).includes(
        normalized(search),
      ),
    )
    .filter((item) => !city || item.input.city === city)
    .filter((item) => !neighborhood || item.input.neighborhood === neighborhood)
    .filter((item) => !propertyType || item.input.propertyType === propertyType)
    .filter((item) => {
      const value = results.get(item.id)!.profit;
      return !profit || (profit === "positive" ? value >= 0 : value < 0);
    })
    .filter((item) => {
      const value = results.get(item.id)!.roi;
      return (
        !roi ||
        (roi === "under10"
          ? (value ?? -Infinity) < 10
          : roi === "10to20"
            ? (value ?? -Infinity) >= 10 && (value ?? Infinity) < 20
            : (value ?? -Infinity) >= 20)
      );
    })
    .filter((item) => {
      const value = results.get(item.id)!.capitalRequired;
      return (
        !capital ||
        (capital === "under250"
          ? value < 250000
          : capital === "250to500"
            ? value >= 250000 && value <= 500000
            : value > 500000)
      );
    })
    .filter(
      (item) =>
        !months ||
        (months === "up6"
          ? item.input.months <= 6
          : months === "7to12"
            ? item.input.months >= 7 && item.input.months <= 12
            : item.input.months > 12),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.input.name.localeCompare(b.input.name, "pt-BR")
        : sort === "roi"
          ? (results.get(b.id)!.roi ?? -Infinity) - (results.get(a.id)!.roi ?? -Infinity)
          : b.updatedAt.localeCompare(a.updatedAt),
    );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const filtersActive = Boolean(
    search || city || neighborhood || propertyType || profit || roi || capital || months,
  );
  const reset = () => {
    setSearch("");
    setCity("");
    setNeighborhood("");
    setPropertyType("");
    setProfit("");
    setRoi("");
    setCapital("");
    setMonths("");
    setPage(1);
  };
  return (
    <>
      <PageHeading
        eyebrow="OPORTUNIDADES NO RADAR"
        title="Minhas análises"
        description="Todos os custos, cenários e possibilidades dos seus imóveis."
        action={
          <div className="heading-actions">
            <Link href="/comparar" className="button button-secondary">
              <GitCompareArrows size={16} />
              Comparar oportunidades
            </Link>
            <NewAnalysisButton />
          </div>
        }
      />
      <section className="card">
        <div className="list-toolbar">
          <div className="search-field">
            <Search size={17} />
            <input
              className="input"
              type="search"
              placeholder="Buscar por imóvel, cidade ou bairro…"
              aria-label="Buscar análises"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="sort-field">
            <SlidersHorizontal size={16} />
            <select
              className="input"
              aria-label="Ordenar análises"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recent">Mais recentes</option>
              <option value="name">Nome do imóvel</option>
              <option value="roi">Maior ROI</option>
            </select>
          </div>
        </div>
        <div className="filter-toolbar" aria-label="Filtros das análises">
          <select
            className="input"
            aria-label="Filtrar por cidade"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas as cidades</option>
            {cities.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <select
            className="input"
            aria-label="Filtrar por bairro"
            value={neighborhood}
            onChange={(e) => {
              setNeighborhood(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos os bairros</option>
            {neighborhoods.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <select
            className="input"
            aria-label="Filtrar por tipo"
            value={propertyType}
            onChange={(e) => {
              setPropertyType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos os tipos</option>
            {[...new Set(analyses.map((item) => item.input.propertyType))].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <select
            className="input"
            aria-label="Filtrar por lucro"
            value={profit}
            onChange={(e) => {
              setProfit(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Qualquer resultado</option>
            <option value="positive">Lucro positivo</option>
            <option value="negative">Prejuízo</option>
          </select>
          <select
            className="input"
            aria-label="Filtrar por ROI"
            value={roi}
            onChange={(e) => {
              setRoi(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Qualquer ROI</option>
            <option value="under10">Abaixo de 10%</option>
            <option value="10to20">10% a 20%</option>
            <option value="over20">20% ou mais</option>
          </select>
          <select
            className="input"
            aria-label="Filtrar por capital"
            value={capital}
            onChange={(e) => {
              setCapital(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Qualquer capital</option>
            <option value="under250">Até R$ 250 mil</option>
            <option value="250to500">R$ 250 mil a R$ 500 mil</option>
            <option value="over500">Acima de R$ 500 mil</option>
          </select>
          <select
            className="input"
            aria-label="Filtrar por prazo"
            value={months}
            onChange={(e) => {
              setMonths(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Qualquer prazo</option>
            <option value="up6">Até 6 meses</option>
            <option value="7to12">7 a 12 meses</option>
            <option value="over12">Acima de 12 meses</option>
          </select>
          {filtersActive && (
            <button className="button button-ghost button-small" onClick={reset}>
              <FilterX size={15} />
              Limpar filtros
            </button>
          )}
        </div>
        <div className="list-utilities">
          <div className="list-count">
            <strong>{filtered.length}</strong> de {analyses.length} oportunidades
          </div>
          <div className="export-actions">
            <button
              className="button button-secondary button-small"
              disabled={!analyses.length}
              onClick={() => {
                downloadText(
                  "flipradar-analises.csv",
                  analysesCsv(analyses),
                  "text/csv;charset=utf-8",
                );
                setExported("CSV exportado com sucesso.");
              }}
            >
              <Download size={15} />
              Exportar CSV
            </button>
            <button
              className="button button-secondary button-small"
              disabled={!analyses.length}
              onClick={() => {
                downloadText("flipradar-backup.json", analysesBackup(analyses), "application/json");
                setExported("Backup JSON exportado com sucesso.");
              }}
            >
              <FileJson size={15} />
              Backup JSON
            </button>
          </div>
        </div>
        <span className="sr-only" role="status" aria-live="polite">
          {exported}
        </span>
        {filtered.length ? (
          <>
            <AnalysesTable analyses={visible} />
            {pageCount > 1 && (
              <nav className="pagination" aria-label="Paginação das análises">
                <button
                  className="button button-secondary button-small"
                  disabled={currentPage === 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  Anterior
                </button>
                <span>
                  Página {currentPage} de {pageCount}
                </span>
                <button
                  className="button button-secondary button-small"
                  disabled={currentPage === pageCount}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Próxima
                </button>
              </nav>
            )}
          </>
        ) : (
          <EmptyState search={filtersActive} />
        )}
      </section>
    </>
  );
}
