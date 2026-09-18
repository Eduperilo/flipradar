"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Calculator,
  Clock3,
  Coins,
  Download,
  CopyPlus,
  Info,
  MapPin,
  Pencil,
  Percent,
  Save,
  SlidersHorizontal,
  Target,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useAnalyses } from "@/components/analysis-provider";
import { LoadingState, MetricCard, PageHeading, SectionHeading } from "@/components/ui";
import { DataErrorState } from "@/components/data-error-state";
import { AnalysisForm } from "@/features/analyses/analysis-form";
import { NegotiationSimulator } from "@/features/analyses/negotiation-simulator";
import { assumptionsSchema } from "@/features/analyses/schema";
import {
  calculateAnalysis,
  calculateScenarios,
  maxPurchasePrice,
  sensitivityMatrix,
} from "@/calculations/finance";
import { derivedMetrics } from "@/calculations/derived";
import { applyConfirmedMutation } from "@/lib/analysis-state";
import { AnalysisConflictError, deleteAnalysis, saveAnalysis } from "@/lib/repository";
import { formatCurrency, formatDate, formatNumber, formatPercent } from "@/lib/format";
import type { Analysis, ScenarioAssumptions } from "@/types/analysis";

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

function AssumptionsEditor({ analysis, onClose }: { analysis: Analysis; onClose: () => void }) {
  const { mode, reconcile, upsertAnalysis } = useAnalyses();
  const [draft, setDraft] = useState(analysis.assumptions);
  const [draftBaseVersion, setDraftBaseVersion] = useState(analysis.version);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<AnalysisConflictError | null>(null);
  async function persist(expectedVersion: number) {
    if (busyRef.current) return;
    const parsed = assumptionsSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await applyConfirmedMutation(
        () =>
          saveAnalysis(mode, analysis.input, parsed.data, {
            id: analysis.id,
            expectedVersion,
          }),
        upsertAnalysis,
        reconcile,
      );
      setDraftBaseVersion(expectedVersion + 1);
      setConflict(null);
      onClose();
    } catch (err) {
      if (err instanceof AnalysisConflictError) {
        upsertAnalysis(err.current);
        setConflict(err);
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : "Não foi possível salvar as premissas.");
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!conflict) await persist(draftBaseVersion);
      }}
    >
      <div className="dialog-heading">
        <h2>Premissas dos cenários</h2>
        <button
          className="icon-button"
          type="button"
          aria-label="Fechar premissas"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <p className="muted">
        Variações em relação aos dados da análise. A reforma altera a base e recalcula a reserva; os
        demais custos permanecem fixos.
      </p>
      {(["conservative", "optimistic"] as const).map((key) => (
        <fieldset className="assumption-fieldset" key={key} disabled={busy}>
          <legend>{key === "conservative" ? "Conservador" : "Otimista"}</legend>
          <div className="assumption-grid">
            {(
              [
                { key: "resalePercent", label: "Revenda (%)" },
                { key: "renovationPercent", label: "Reforma (%)" },
                { key: "monthsDelta", label: "Prazo (+/− meses)" },
              ] as const
            ).map((field) => (
              <div className="field" key={field.key}>
                <label className="field-label" htmlFor={`${key}-${field.key}`}>
                  {field.label}
                </label>
                <input
                  className="input"
                  type="number"
                  id={`${key}-${field.key}`}
                  required
                  step={field.key === "monthsDelta" ? "1" : "0.1"}
                  min={field.key === "monthsDelta" ? -600 : -100}
                  max={field.key === "monthsDelta" ? 600 : 1000}
                  value={Number.isNaN(draft[key][field.key]) ? "" : draft[key][field.key]}
                  onChange={(e) =>
                    setDraft((current) => ({
                      ...current,
                      [key]: {
                        ...current[key],
                        [field.key]: e.target.value === "" ? NaN : Number(e.target.value),
                      },
                    }))
                  }
                />
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      <p className="field-help">O prazo dos cenários é limitado a, no mínimo, 1 mês.</p>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {conflict && (
        <div className="notice notice-error" role="alert">
          <p>As premissas foram alteradas em outro local. Seu rascunho foi preservado.</p>
          <div className="form-actions conflict-actions">
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={(event) =>
                event.currentTarget.form?.querySelector<HTMLInputElement>("input")?.focus()
              }
              disabled={busy}
            >
              Continuar revisando meu rascunho
            </button>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => {
                if (
                  !window.confirm("Carregar as premissas mais recentes e descartar seu rascunho?")
                )
                  return;
                setDraft(conflict.current.assumptions);
                setDraftBaseVersion(conflict.current.version);
                setConflict(null);
              }}
              disabled={busy}
            >
              Carregar versão mais recente
            </button>
            <button
              type="button"
              className="button button-primary button-small"
              onClick={() => void persist(conflict.current.version)}
              disabled={busy}
            >
              Sobrescrever com meu rascunho
            </button>
          </div>
        </div>
      )}
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={onClose}>
          Cancelar
        </button>
        <button className="button button-primary" disabled={busy || Boolean(conflict)}>
          <Save size={15} />
          {busy ? "Salvando…" : "Salvar premissas"}
        </button>
      </div>
    </form>
  );
}

function MaximumPurchase({ analysis }: { analysis: Analysis }) {
  const [target, setTarget] = useState("20");
  const targetValue = target === "" ? NaN : Number(target);
  const maximum = maxPurchasePrice(analysis.input, targetValue);
  return (
    <section className="card purchase-tool" id="preco-maximo">
      <div className="purchase-intro">
        <span className="purchase-tool-icon">
          <Target size={25} />
        </span>
        <span className="eyebrow">NEGOCIE COM CLAREZA</span>
        <h2>Quanto você pode pagar?</h2>
        <p>
          Defina seu ROI desejado e encontre o preço máximo de compra, mantendo a revenda e todos os
          demais custos constantes.
        </p>
      </div>
      <div className="purchase-calculation">
        <label className="field-label" htmlFor="target-roi">
          Meu ROI desejado
        </label>
        <div className="target-input">
          <input
            className="input"
            id="target-roi"
            type="number"
            min="0"
            max="10000"
            step="0.1"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
          <span>%</span>
        </div>
        <div className="purchase-result" aria-live="polite">
          <span>Preço máximo de compra</span>
          <strong>{maximum === null ? "Sem preço viável" : formatCurrency(maximum, true)}</strong>
          <small>
            {maximum === null
              ? "Revise o ROI desejado, os custos ou o preço de revenda."
              : `Compra informada: ${formatCurrency(analysis.input.purchasePrice)}`}
          </small>
        </div>
        <p className="field-help">
          Custos de aquisição em reais são mantidos fixos. O cálculo não reajusta ITBI ou outros
          tributos automaticamente.
        </p>
      </div>
    </section>
  );
}

function CostBreakdown({ analysis }: { analysis: Analysis }) {
  const i = analysis.input;
  const r = calculateAnalysis(i);
  const groups = [
    {
      title: "Aquisição",
      total: r.acquisition,
      rows: [
        ["Preço de compra", i.purchasePrice],
        ["ITBI", i.itbi],
        ["Cartório e registro", i.registry],
        ["Assessoria / documentação", i.advisory],
        ["Outros custos", i.acquisitionOther],
      ],
    },
    {
      title: "Reforma",
      total: r.renovation,
      rows: [
        ["Reforma base", i.renovation],
        [`Imprevistos (${formatPercent(i.contingencyPercent)})`, r.contingency],
        ["Mobiliário", i.furniture],
        ["Outros custos", i.renovationOther],
      ],
    },
    {
      title: `Carregamento · ${i.months} meses`,
      total: r.holding,
      rows: [
        ["Condomínio / mês", i.condoMonthly],
        ["IPTU / mês", i.iptuMonthly],
        ["Energia, água e outros / mês", i.utilitiesMonthly],
        ["Outros custos / mês", i.holdingOtherMonthly],
      ],
    },
    {
      title: "Venda",
      total: r.saleCosts,
      rows: [
        [`Corretagem (${formatPercent(i.brokeragePercent)})`, r.brokerage],
        ["Outros custos da venda", i.saleOther],
        ["Tributos informados", i.saleTaxes],
      ],
    },
  ];
  return (
    <section className="card cost-card">
      <SectionHeading
        title="Cada custo, sem surpresas"
        description="Detalhamento dos valores que compõem sua estimativa."
      />
      <div className="cost-grid">
        {groups.map((group) => (
          <div className="cost-group" key={group.title}>
            <h3>{group.title}</h3>
            <dl>
              {group.rows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{formatCurrency(value as number, true)}</dd>
                </div>
              ))}
            </dl>
            <div className="cost-total">
              <span>Total</span>
              <strong>{formatCurrency(group.total, true)}</strong>
            </div>
          </div>
        ))}
      </div>
      <div className="cost-summary">
        <span>
          Investimento <strong>{formatCurrency(r.investment)}</strong>
        </span>
        <span>
          Despesas da venda <strong>{formatCurrency(r.saleCosts)}</strong>
        </span>
        <span>
          Capital necessário <strong>{formatCurrency(r.capitalRequired)}</strong>
        </span>
      </div>
    </section>
  );
}

function Sensitivity({ analysis }: { analysis: Analysis }) {
  const cells = sensitivityMatrix(analysis.input);
  return (
    <section className="card sensitivity-card">
      <SectionHeading
        title="E se os números mudarem?"
        description="Lucro e ROI com variações na revenda e na reforma base. A reserva acompanha a reforma."
      />
      <div className="sensitivity-axis">
        PREÇO DE REVENDA <ArrowUpRight size={13} />
      </div>
      <div
        className="table-scroll"
        tabIndex={0}
        role="region"
        aria-label="Matriz de sensibilidade com rolagem horizontal"
      >
        <table className="sensitivity-table">
          <caption className="sr-only">
            Matriz de sensibilidade: linhas variam a reforma e colunas variam a revenda. Cada célula
            mostra lucro e ROI.
          </caption>
          <thead>
            <tr>
              <th>Reforma ↓</th>
              {[-10, -5, 0, 5, 10].map((value) => (
                <th key={value}>{value === 0 ? "Base" : `${value > 0 ? "+" : ""}${value}%`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[0, 10, 20].map((row) => (
              <tr key={row}>
                <th>{row === 0 ? "Base" : `+${row}%`}</th>
                {cells
                  .filter((cell) => cell.renovationPercent === row)
                  .map((cell) => (
                    <td
                      className={`${cell.result.profit < 0 ? "sensitivity-negative" : "sensitivity-positive"} ${row === 0 && cell.resalePercent === 0 ? "sensitivity-base" : ""}`}
                      key={cell.resalePercent}
                    >
                      <strong>{formatCurrency(cell.result.profit)}</strong>
                      <span>{formatPercent(cell.result.roi)} ROI</span>
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="chart-footnote">
        <span className="matrix-key" />
        Contorno indica o cenário base. Cores distinguem lucro positivo e negativo, sem avaliar a
        qualidade da operação.
      </p>
    </section>
  );
}

export function AnalysisDetail({ id }: { id: string }) {
  const { analyses, loading, error, mode, reconcile, upsertAnalysis, removeAnalysis } =
    useAnalyses();
  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);
  const assumptionsDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  if (loading) return <LoadingState />;
  if (error) return <DataErrorState message={error} />;
  const analysis = analyses.find((item) => item.id === id);
  if (!analysis)
    return (
      <div className="card empty-state">
        <h1>Análise não encontrada</h1>
        <p>Ela pode ter sido excluída ou não estar disponível neste workspace.</p>
        <Link href="/analises" className="button button-primary">
          Voltar às análises
        </Link>
      </div>
    );
  const result = calculateAnalysis(analysis.input);
  const derived = derivedMetrics(analysis.input, result, maxPurchasePrice(analysis.input, 20));
  const scenarios = calculateScenarios(analysis.input, analysis.assumptions);
  const analysisVersion = analysis.version;
  async function save(
    input: Analysis["input"],
    assumptions: ScenarioAssumptions,
    expectedVersion?: number,
  ) {
    try {
      await applyConfirmedMutation(
        () =>
          saveAnalysis(mode, input, assumptions, {
            id,
            expectedVersion: expectedVersion ?? analysisVersion,
          }),
        upsertAnalysis,
        reconcile,
      );
      setEditing(false);
    } catch (error) {
      if (error instanceof AnalysisConflictError) upsertAnalysis(error.current);
      throw error;
    }
  }
  if (editing)
    return (
      <>
        <PageHeading
          eyebrow="REFINE SUA ESTIMATIVA"
          title="Editar análise"
          description={analysis.input.name}
        />
        <AnalysisForm initialAnalysis={analysis} onSave={save} onCancel={() => setEditing(false)} />
      </>
    );
  return (
    <>
      <div className="print-report-header">
        <strong>FLIPRADAR</strong>
        <span>Relatório de viabilidade · {formatDate(new Date().toISOString())}</span>
      </div>
      <Link className="back-link" href="/analises">
        <ArrowLeft size={15} />
        Todas as análises
      </Link>
      <div className="detail-heading">
        <div>
          <div className="detail-eyebrow">
            <span className="eyebrow">ANÁLISE DE VIABILIDADE</span>
            {analysis.isDemo && (
              <span className="tag tag-demo">Demonstração · dados fictícios</span>
            )}
          </div>
          <h1>{analysis.input.name}</h1>
          <p className="detail-location">
            <MapPin size={15} />
            {analysis.input.neighborhood}, {analysis.input.city}
            <span>·</span>
            {analysis.input.propertyType}
            <span>·</span>
            {formatNumber(analysis.input.area)} m²
          </p>
        </div>
        <div className="detail-actions">
          <button className="button button-secondary" onClick={() => window.print()}>
            <Download size={15} />
            <span>Imprimir / Salvar PDF</span>
          </button>
          <button
            className="button button-secondary"
            disabled={duplicating}
            onClick={async () => {
              setDuplicating(true);
              setActionError(null);
              try {
                const duplicated = await applyConfirmedMutation(
                  () =>
                    saveAnalysis(
                      mode,
                      { ...analysis.input, name: `${analysis.input.name} — cópia` },
                      analysis.assumptions,
                    ),
                  upsertAnalysis,
                  reconcile,
                );
                router.push(`/analises/${duplicated.id}`);
              } catch (err) {
                setActionError(
                  err instanceof Error ? err.message : "Não foi possível duplicar a análise.",
                );
                setDuplicating(false);
              }
            }}
          >
            <CopyPlus size={15} />
            {duplicating ? "Duplicando…" : "Duplicar análise"}
          </button>
          <button className="button button-secondary" onClick={() => setEditing(true)}>
            <Pencil size={15} />
            Editar
          </button>
          <button
            className="icon-button delete-trigger"
            aria-label="Excluir análise"
            onClick={() => deleteDialog.current?.showModal()}
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
      <div className="deal-strip">
        <div>
          <span>Compra estimada</span>
          <strong>{formatCurrency(analysis.input.purchasePrice)}</strong>
        </div>
        <ArrowRightIcon />
        <div>
          <span>Revenda esperada</span>
          <strong>{formatCurrency(analysis.input.resalePrice)}</strong>
        </div>
        <span className="deal-updated">Atualizada em {formatDate(analysis.updatedAt)}</span>
      </div>
      <section className="metrics-grid detail-metrics" aria-label="Resultado da análise">
        <MetricCard
          label="Investimento total"
          value={formatCurrency(result.investment)}
          caption="Aquisição + reforma + carregamento"
          icon={<Wallet size={18} />}
        />
        <MetricCard
          label="Lucro estimado"
          value={formatCurrency(result.profit)}
          caption="Após custos e tributos informados"
          icon={<Coins size={18} />}
          accent
        />
        <MetricCard
          label="ROI da operação"
          value={formatPercent(result.roi)}
          caption="Sobre o capital, incluindo custos da venda"
          icon={<Percent size={18} />}
        />
        <MetricCard
          label="Margem sobre venda"
          value={formatPercent(result.margin)}
          caption="Lucro em relação à revenda"
          icon={<Calculator size={18} />}
        />
        <MetricCard
          label="Prazo estimado"
          value={`${analysis.input.months} meses`}
          caption="Da aquisição à revenda"
          icon={<Clock3 size={18} />}
        />
      </section>
      <div className="secondary-metrics">
        <div>
          <span>Preço de equilíbrio</span>
          <strong>
            {result.breakEven === null ? "Não definido" : formatCurrency(result.breakEven, true)}
          </strong>
          <small>Revenda mínima, incluindo corretagem</small>
        </div>
        <div>
          <span>Estimativa anualizada</span>
          <strong>{formatPercent(result.annualizedRoi)}</strong>
          <small>Projeção matemática, sem promessa de rendimento</small>
        </div>
        <div>
          <span>Capital necessário</span>
          <strong>{formatCurrency(result.capitalRequired)}</strong>
          <small>Reserva conservadora, incluindo despesas da venda</small>
        </div>
      </div>
      <section className="card derived-card">
        <SectionHeading
          title="Referências da oportunidade"
          description="Métricas complementares para apoiar sua leitura do imóvel."
        />
        <dl className="derived-grid">
          <div>
            <dt>Desconto sobre anúncio</dt>
            <dd>{formatPercent(derived.askingDiscount)}</dd>
          </div>
          <div>
            <dt>Compra por m²</dt>
            <dd>
              {derived.purchasePerSquareMeter === null
                ? "—"
                : formatCurrency(derived.purchasePerSquareMeter, true)}
            </dd>
          </div>
          <div>
            <dt>Reforma por m²</dt>
            <dd>
              {derived.renovationPerSquareMeter === null
                ? "—"
                : formatCurrency(derived.renovationPerSquareMeter, true)}
            </dd>
          </div>
          <div>
            <dt>Revenda por m²</dt>
            <dd>
              {derived.resalePerSquareMeter === null
                ? "—"
                : formatCurrency(derived.resalePerSquareMeter, true)}
            </dd>
          </div>
          <div>
            <dt>Ganho compra → revenda</dt>
            <dd>{formatCurrency(derived.purchaseToResaleGain, true)}</dd>
          </div>
          <div>
            <dt>Compra → preço de equilíbrio</dt>
            <dd>
              {derived.purchaseToBreakEven === null
                ? "—"
                : formatCurrency(derived.purchaseToBreakEven, true)}
            </dd>
          </div>
          <div>
            <dt>Compra atual → limite a 20%</dt>
            <dd>
              {derived.purchaseToMaximum === null
                ? "—"
                : formatCurrency(derived.purchaseToMaximum, true)}
            </dd>
          </div>
        </dl>
      </section>
      {actionError && (
        <p className="notice notice-error" role="alert">
          {actionError}
        </p>
      )}
      <NegotiationSimulator analysis={analysis} />
      <section className="scenarios-section">
        <div className="section-heading">
          <div>
            <h2>Veja a operação por outros ângulos</h2>
            <p>Compare premissas. Antecipe possibilidades.</p>
          </div>
          <button
            className="button button-secondary button-small"
            onClick={() => {
              setAssumptionsOpen(true);
              assumptionsDialog.current?.showModal();
            }}
          >
            <SlidersHorizontal size={15} />
            Editar premissas
          </button>
        </div>
        <div className="scenario-grid">
          {scenarios.map((scenario) => (
            <article className={`card scenario-card scenario-${scenario.key}`} key={scenario.key}>
              <div className="scenario-title">
                <span className="scenario-dot" />
                <h3>{scenario.label}</h3>
                {scenario.key === "base" && <span className="tag">Seus dados</span>}
              </div>
              <div className="scenario-profit">
                <span>Lucro estimado</span>
                <strong>{formatCurrency(scenario.result.profit)}</strong>
              </div>
              <div className="scenario-metrics">
                <div>
                  <span>ROI</span>
                  <strong>{formatPercent(scenario.result.roi)}</strong>
                </div>
                <div>
                  <span>Margem</span>
                  <strong>{formatPercent(scenario.result.margin)}</strong>
                </div>
              </div>
              <dl className="scenario-details">
                <div>
                  <dt>Investimento total</dt>
                  <dd>{formatCurrency(scenario.result.investment)}</dd>
                </div>
                <div>
                  <dt>Capital necessário</dt>
                  <dd>{formatCurrency(scenario.result.capitalRequired)}</dd>
                </div>
                <div>
                  <dt>Revenda</dt>
                  <dd>{formatCurrency(scenario.input.resalePrice)}</dd>
                </div>
                <div>
                  <dt>Reforma base</dt>
                  <dd>{formatCurrency(scenario.input.renovation)}</dd>
                </div>
                <div>
                  <dt>Prazo</dt>
                  <dd>{scenario.input.months} meses</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      </section>
      <section className="dashboard-charts detail-charts">
        <div className="card chart-card">
          <SectionHeading title="Composição do capital" description="Todos os custos da operação" />
          <CapitalChart result={result} />
        </div>
        <div className="card chart-card">
          <SectionHeading
            title="Comparação dos cenários"
            description="ROI estimado em cada perspectiva"
          />
          <ScenarioChart scenarios={scenarios} />
        </div>
      </section>
      <Sensitivity analysis={analysis} />
      <CostBreakdown analysis={analysis} />
      <MaximumPurchase analysis={analysis} />
      <div className="notice financial-notice">
        <Info size={18} />
        <p>
          Esta análise representa uma estimativa financeira. Tributos são informados por você e
          dependem da sua situação jurídica e fiscal. Custos de financiamento, inflação e custo de
          oportunidade não são calculados automaticamente.
        </p>
      </div>
      <dialog
        aria-label="Premissas dos cenários"
        ref={assumptionsDialog}
        className="assumptions-dialog"
        onClose={() => setAssumptionsOpen(false)}
      >
        {assumptionsOpen && (
          <AssumptionsEditor
            analysis={analysis}
            onClose={() => assumptionsDialog.current?.close()}
          />
        )}
      </dialog>
      <dialog
        aria-label="Confirmar exclusão da análise"
        ref={deleteDialog}
        className="confirm-dialog"
      >
        <h2>Excluir esta análise?</h2>
        <p>
          A análise “{analysis.input.name}” será removida deste workspace. Essa ação não pode ser
          desfeita.
        </p>
        {actionError && (
          <p className="field-error" role="alert">
            {actionError}
          </p>
        )}
        <div className="form-actions">
          <button
            className="button button-secondary"
            onClick={() => deleteDialog.current?.close()}
            disabled={deleting}
          >
            Cancelar
          </button>
          <button
            className="button button-danger"
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              setActionError(null);
              try {
                await applyConfirmedMutation(
                  async () => {
                    await deleteAnalysis(mode, { id, expectedVersion: analysis.version });
                    return id;
                  },
                  removeAnalysis,
                  reconcile,
                );
                router.push("/analises");
              } catch (err) {
                if (err instanceof AnalysisConflictError) {
                  upsertAnalysis(err.current);
                  deleteDialog.current?.close();
                  setActionError(
                    "A análise mudou em outro local. Revise a versão atual antes de confirmar a exclusão novamente.",
                  );
                } else {
                  setActionError(err instanceof Error ? err.message : "Não foi possível excluir.");
                }
                setDeleting(false);
              }
            }}
          >
            {deleting ? "Excluindo…" : "Excluir análise"}
          </button>
        </div>
      </dialog>
    </>
  );
}
function ArrowRightIcon() {
  return (
    <span className="deal-arrow" aria-hidden="true">
      →
    </span>
  );
}
