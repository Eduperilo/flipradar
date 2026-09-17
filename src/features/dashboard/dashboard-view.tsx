"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  ChartNoAxesCombined,
  Coins,
  FolderOpen,
  GitCompareArrows,
  Plus,
  ScanLine,
  Wallet,
} from "lucide-react";
import { useAnalyses } from "@/components/analysis-provider";
import { aggregateAnalyses, calculateAnalysis, calculateScenarios } from "@/calculations/finance";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { AnalysesTable } from "@/components/analyses-table";
import {
  EmptyState,
  LoadingState,
  MetricCard,
  NewAnalysisButton,
  PageHeading,
  SectionHeading,
} from "@/components/ui";
import { DataErrorState } from "@/components/data-error-state";

const CapitalChart = dynamic(
  () => import("@/components/analysis-charts").then((module) => module.CapitalChart),
  {
    ssr: false,
    loading: () => (
      <div className="chart-loading" role="status">
        Carregando gráfico…
      </div>
    ),
  },
);
const ScenarioChart = dynamic(
  () => import("@/components/analysis-charts").then((module) => module.ScenarioChart),
  {
    ssr: false,
    loading: () => (
      <div className="chart-loading" role="status">
        Carregando gráfico…
      </div>
    ),
  },
);

function ArchitectureIllustration() {
  return (
    <svg className="architecture-illustration" viewBox="0 0 380 235" fill="none" aria-hidden="true">
      <ellipse cx="215" cy="203" rx="150" ry="22" fill="#0d3029" opacity=".25" />
      <g stroke="#8ca99a" strokeWidth="1">
        <path d="m114 102 102-51 106 56-104 52z" fill="#395e51" />
        <path d="M114 102v89l104 40v-72z" fill="#284d41" />
        <path d="M218 159v72l104-52v-72z" fill="#315a4b" />
        <path d="m119 96 98-51 111 58-6 6-105-54-99 49z" fill="#bbccb4" />
        <path d="M148 107V72l69-36 71 38v33l-71-38z" fill="#d0d9bf" />
        <path d="m148 72 69 36 71-34M217 108v38" />
        <path d="M178 113v45l24 10v-43zM135 100v42l24 10v-44" fill="#173c32" />
        <path d="m237 135 24-13v41l-24 13zM279 114l24-13v42l-24 13z" fill="#c9a376" />
        <path d="m234 188 67-33v17l-67 34z" fill="#173c32" />
        <path d="M152 176v-30l31 13v32z" fill="#d6bd95" />
        <path d="m94 193 19-10M332 161l16 8M101 123l-16 8M203 31l15-8 17 9" opacity=".5" />
      </g>
      <circle cx="318" cy="48" r="26" fill="#dcb285" />
      <path
        d="m307 53 7-7 6 4 10-11m-10 0h10v10"
        stroke="#244638"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M74 193v-39" stroke="#adc0a5" strokeWidth="3" />
      <ellipse cx="74" cy="145" rx="13" ry="24" fill="#719778" />
      <path d="M348 197v-30" stroke="#adc0a5" strokeWidth="2" />
      <ellipse cx="348" cy="159" rx="10" ry="18" fill="#719778" />
      <g stroke="#5a8170" strokeDasharray="3 5">
        <path d="M51 209h310M95 40v177M336 84v131" />
      </g>
    </svg>
  );
}

export function DashboardView() {
  const { analyses, loading, error, mode } = useAnalyses();
  if (loading) return <LoadingState />;
  if (error) return <DataErrorState message={error} />;
  const metrics = aggregateAnalyses(analyses);
  const recent = [...analyses].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const featured = recent[0];
  return (
    <>
      <PageHeading
        eyebrow="SEU PAINEL DE INVESTIMENTOS"
        title="Cada imóvel, uma decisão mais clara."
        description="Uma visão completa das suas oportunidades de compra, reforma e revenda."
        action={<NewAnalysisButton />}
      />
      <section className="dashboard-hero">
        <div className="hero-copy">
          <span className="hero-kicker">
            <span />
            DO PRIMEIRO NÚMERO À PRÓXIMA DECISÃO
          </span>
          <h2>
            Encontre o potencial.
            <br />
            <span>Conheça todos os custos.</span>
          </h2>
          <p>
            Simule cenários, compare resultados e negocie
            <br className="desktop-break" /> com os números a seu favor.
          </p>
          <Link href="/analises/nova" className="button button-cream">
            Começar uma análise
            <ArrowUpRight size={16} />
          </Link>
        </div>
        <ArchitectureIllustration />
        <span className="hero-watermark">FLIPRADAR / ANÁLISE IMOBILIÁRIA</span>
      </section>
      <div className="section-label">
        <span>Seu portfólio em números</span>
        <span className="muted">
          {mode === "demo" ? "Workspace de demonstração" : "Todas as análises"}
        </span>
      </div>
      <section className="metrics-grid" aria-label="Indicadores do portfólio">
        <MetricCard
          label="Imóveis analisados"
          value={String(metrics.count).padStart(2, "0")}
          caption="Oportunidades no seu radar"
          icon={<Building2 size={18} />}
        />
        <MetricCard
          label="Capital necessário"
          value={formatCurrency(metrics.capital)}
          caption="Inclui despesas estimadas da venda"
          icon={<Wallet size={18} />}
        />
        <MetricCard
          label="Lucro potencial"
          value={formatCurrency(metrics.profit)}
          caption="Resultado operacional agregado"
          icon={<Coins size={18} />}
          accent
        />
        <MetricCard
          label="ROI médio"
          value={formatPercent(metrics.averageRoi)}
          caption="Média simples das análises válidas"
          icon={<ChartNoAxesCombined size={18} />}
        />
        <MetricCard
          label="Prazo médio"
          value={
            metrics.averageMonths === null ? "—" : `${formatNumber(metrics.averageMonths)} meses`
          }
          caption="Tempo estimado da carteira"
          icon={<ScanLine size={18} />}
        />
        <MetricCard
          label="Margem média"
          value={formatPercent(metrics.averageMargin)}
          caption="Média simples sobre as revendas"
          icon={<ChartNoAxesCombined size={18} />}
        />
      </section>
      {featured ? (
        <>
          <div className="dashboard-chart-heading">
            <span className="eyebrow">EM FOCO</span>
            <Link href={`/analises/${featured.id}`}>
              {featured.input.name}
              <ArrowUpRight size={14} />
            </Link>
            {featured.isDemo && <span className="tag tag-demo">Demonstração</span>}
          </div>
          <section className="dashboard-charts">
            <div className="card chart-card">
              <SectionHeading
                title="Para onde vai o capital"
                description="Composição estimada da operação"
              />
              <CapitalChart result={calculateAnalysis(featured.input)} />
            </div>
            <div className="card chart-card">
              <SectionHeading
                title="Uma operação. Três perspectivas."
                description="ROI estimado em diferentes cenários"
              />
              <ScenarioChart scenarios={calculateScenarios(featured.input, featured.assumptions)} />
            </div>
          </section>
        </>
      ) : (
        <div className="card">
          <EmptyState />
        </div>
      )}
      <section className="card recent-card">
        <div className="card-heading">
          <SectionHeading
            title="Análises recentes"
            description="Acompanhe os números de cada oportunidade."
            link={{ href: "/analises", label: "Ver todas" }}
          />
        </div>
        {recent.length ? (
          <AnalysesTable analyses={recent.slice(0, 5)} />
        ) : (
          <div className="compact-empty">
            <FolderOpen size={20} />
            As suas análises aparecerão aqui.
          </div>
        )}
        <div className="recent-actions">
          <Link className="table-footer-link" href="/analises/nova">
            <Plus size={16} />
            Adicionar uma oportunidade
            <ArrowRight size={15} />
          </Link>
          <Link className="table-footer-link" href="/comparar">
            <GitCompareArrows size={16} />
            Comparar oportunidades
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>
      <div className="dashboard-footnote">
        <ScanLine size={15} />
        <p>
          Seu critério, sua decisão. O FlipRadar apresenta estimativas; você define os parâmetros da
          operação.
        </p>
      </div>
    </>
  );
}
