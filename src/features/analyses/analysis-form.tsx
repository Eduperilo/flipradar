"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  CircleAlert,
  Clock3,
  FileText,
  Hammer,
  Info,
  LoaderCircle,
  Save,
  TrendingUp,
} from "lucide-react";
import { calculateAnalysis } from "@/calculations/finance";
import { analysisInputSchema, defaultAssumptions } from "@/features/analyses/schema";
import { blankAnalysisInput } from "@/lib/demo-data";
import { formatCurrency, formatPercent } from "@/lib/format";
import { AnalysisConflictError } from "@/lib/repository";
import {
  PROPERTY_TYPES,
  type Analysis,
  type AnalysisInput,
  type ScenarioAssumptions,
} from "@/types/analysis";

type AnalysisFormProps = {
  initialAnalysis?: Analysis;
  onSave: (
    input: AnalysisInput,
    assumptions: ScenarioAssumptions,
    expectedVersion?: number,
  ) => Promise<void>;
  onCancel?: () => void;
};

type FormValues = { [Key in keyof AnalysisInput]: string };
type FieldErrors = Partial<Record<keyof AnalysisInput, string>>;
type FieldKey = keyof AnalysisInput;

const numericKeys = [
  "area",
  "askingPrice",
  "purchasePrice",
  "itbi",
  "registry",
  "advisory",
  "acquisitionOther",
  "renovation",
  "contingencyPercent",
  "furniture",
  "renovationOther",
  "months",
  "condoMonthly",
  "iptuMonthly",
  "utilitiesMonthly",
  "holdingOtherMonthly",
  "resalePrice",
  "brokeragePercent",
  "saleOther",
  "saleTaxes",
] as const satisfies readonly FieldKey[];

const steps = [
  { id: "imovel", label: "Imóvel" },
  { id: "aquisicao", label: "Aquisição" },
  { id: "reforma", label: "Reforma" },
  { id: "carregamento", label: "Carregamento" },
  { id: "venda", label: "Venda" },
];

function toFormValues(input: AnalysisInput): FormValues {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, String(value)]),
  ) as FormValues;
}

function toSchemaInput(values: FormValues) {
  const numericValues = Object.fromEntries(
    numericKeys.map((key) => [
      key,
      values[key].trim() === "" ? undefined : Number(values[key].replace(",", ".")),
    ]),
  );
  return { ...values, ...numericValues };
}

type InputFieldProps = {
  name: FieldKey;
  label: string;
  value: string;
  onChange: (name: FieldKey, value: string) => void;
  onBlur: (name: FieldKey) => void;
  error?: string;
  kind?: "text" | "money" | "percent" | "number";
  placeholder?: string;
  help?: string;
  suffix?: string;
  wide?: boolean;
  min?: number;
  max?: number;
  step?: string;
  required?: boolean;
  disabled?: boolean;
};

function InputField({
  name,
  label,
  value,
  onChange,
  onBlur,
  error,
  kind = "money",
  placeholder,
  help,
  suffix,
  wide,
  min = 0,
  max,
  step = "0.01",
  required,
  disabled,
}: InputFieldProps) {
  const inputId = `analysis-${name}`;
  const prefix = kind === "money" ? "R$" : undefined;
  const endLabel = kind === "percent" ? "%" : suffix;
  const describedBy =
    [help ? `${inputId}-help` : "", error ? `${inputId}-error` : ""].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className={`field${wide ? " field-span-2" : ""}`}>
      <label className="field-label" htmlFor={inputId}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <div className="field-control">
        {prefix ? (
          <span className="field-affix field-affix-start" aria-hidden="true">
            {prefix}
          </span>
        ) : null}
        <input
          className={`input${prefix ? " input-affixed" : ""}${endLabel ? " input-suffixed" : ""}`}
          id={inputId}
          name={name}
          type={kind === "text" ? "text" : "number"}
          inputMode={kind === "text" ? undefined : "decimal"}
          lang="pt-BR"
          value={value}
          placeholder={placeholder}
          min={kind === "text" ? undefined : min}
          max={kind === "text" ? undefined : max}
          step={kind === "text" ? undefined : step}
          required={required}
          disabled={disabled}
          maxLength={kind === "text" ? 160 : undefined}
          onChange={(event) => onChange(name, event.target.value)}
          onBlur={(event) => {
            const next = event.relatedTarget;
            // Submit validates every field. Avoid inserting a blur error between
            // pointer-down and pointer-up and moving the submit button away.
            if (
              next instanceof HTMLButtonElement &&
              next.type === "submit" &&
              next.form === event.currentTarget.form
            )
              return;
            onBlur(name);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        {endLabel ? (
          <span className="field-affix field-affix-end" aria-hidden="true">
            {endLabel}
          </span>
        ) : null}
      </div>
      {help ? (
        <p className="field-help" id={`${inputId}-help`}>
          {help}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" id={`${inputId}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function AnalysisForm({ initialAnalysis, onSave, onCancel }: AnalysisFormProps) {
  const [draftBaseVersion, setDraftBaseVersion] = useState(initialAnalysis?.version);
  const [draftAssumptions, setDraftAssumptions] = useState(
    initialAnalysis?.assumptions ?? defaultAssumptions,
  );
  const [values, setValues] = useState<FormValues>(() =>
    toFormValues(initialAnalysis?.input ?? blankAnalysisInput),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<AnalysisConflictError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const initialValues = useMemo(
    () => toFormValues(initialAnalysis?.input ?? blankAnalysisInput),
    [initialAnalysis],
  );
  const dirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(initialValues),
    [values, initialValues],
  );

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty || submittingRef.current) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const preview = useMemo(() => {
    try {
      // The financial engine handles zero values while the save schema requires
      // a complete opportunity. This keeps the preview useful during entry.
      const input = { ...blankAnalysisInput };
      for (const key of numericKeys) input[key] = Number(values[key].replace(",", "."));
      return calculateAnalysis(input);
    } catch {
      return null;
    }
  }, [values]);

  function updateField(name: FieldKey, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setSaveError(null);
  }

  function validateField(name: FieldKey) {
    const parsed = analysisInputSchema.safeParse(toSchemaInput(values));
    const error = parsed.success
      ? undefined
      : parsed.error.issues.find((issue) => issue.path[0] === name)?.message;
    setErrors((current) => ({ ...current, [name]: error }));
  }

  async function saveDraft(expectedVersion?: number) {
    if (submittingRef.current) return;
    const parsed = analysisInputSchema.safeParse(toSchemaInput(values));
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const name = issue.path[0] as FieldKey;
        if (name && !nextErrors[name]) nextErrors[name] = issue.message;
      }
      setErrors(nextErrors);
      setSaveError("Revise os campos destacados para salvar sua análise.");
      const firstField = Object.keys(nextErrors)[0];
      if (firstField) {
        const element = formRef.current?.elements.namedItem(firstField);
        if (element instanceof HTMLElement) {
          element.focus();
          element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrors({});
    setSaveError(null);
    try {
      await onSave(parsed.data, draftAssumptions, expectedVersion ?? draftBaseVersion);
      setDraftBaseVersion((expectedVersion ?? draftBaseVersion ?? 0) + 1);
      setConflict(null);
    } catch (error) {
      if (error instanceof AnalysisConflictError) {
        setConflict(error);
        setSaveError(null);
        return;
      }
      setSaveError(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar a análise. Tente novamente.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (conflict) return;
    await saveDraft();
  }

  const commonProps = { onChange: updateField, onBlur: validateField, disabled: submitting };
  function field(
    name: FieldKey,
    props: Omit<InputFieldProps, "name" | "value" | "onChange" | "onBlur" | "error">,
  ) {
    return (
      <InputField
        name={name}
        value={values[name]}
        error={errors[name]}
        {...commonProps}
        {...props}
      />
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate aria-busy={submitting}>
      <nav className="form-step-nav" aria-label="Seções da análise">
        {steps.map((section, index) => (
          <a key={section.id} href={`#${section.id}`} className="form-step">
            <span className="form-step-index">{String(index + 1).padStart(2, "0")}</span>
            {section.label}
          </a>
        ))}
      </nav>

      <div className="form-layout">
        <div className="form-main">
          <section className="card form-section" id="imovel" aria-labelledby="imovel-title">
            <div className="section-heading form-section-title">
              <span className="section-icon">
                <Building2 size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">01 · A oportunidade</p>
                <h2 id="imovel-title">Sobre o imóvel</h2>
              </div>
            </div>
            <p className="muted form-section-description">
              Identifique o imóvel e informe os valores de negociação. Campos com * são
              obrigatórios.
            </p>
            <div className="form-grid">
              {field("name", {
                label: "Nome da oportunidade",
                kind: "text",
                placeholder: "Ex.: Apartamento Águas Claras",
                wide: true,
                required: true,
              })}
              {field("city", {
                label: "Cidade",
                kind: "text",
                placeholder: "Ex.: Brasília",
                required: true,
              })}
              {field("neighborhood", {
                label: "Bairro",
                kind: "text",
                placeholder: "Ex.: Águas Claras",
                required: true,
              })}
              <div className="field">
                <label className="field-label" htmlFor="analysis-propertyType">
                  Tipo do imóvel *
                </label>
                <select
                  className="input"
                  id="analysis-propertyType"
                  name="propertyType"
                  required
                  disabled={submitting}
                  value={values.propertyType}
                  onChange={(event) => updateField("propertyType", event.target.value)}
                  onBlur={() => validateField("propertyType")}
                  aria-invalid={Boolean(errors.propertyType)}
                  aria-describedby={errors.propertyType ? "analysis-propertyType-error" : undefined}
                >
                  {PROPERTY_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                {errors.propertyType ? (
                  <p className="field-error" id="analysis-propertyType-error">
                    {errors.propertyType}
                  </p>
                ) : null}
              </div>
              {field("area", {
                label: "Área privativa",
                kind: "number",
                suffix: "m²",
                required: true,
              })}
              {field("askingPrice", {
                label: "Preço anunciado",
                help: "Valor de referência do anúncio.",
              })}
              {field("purchasePrice", {
                label: "Preço de compra estimado",
                help: "Valor negociado usado nos cálculos.",
                required: true,
              })}
            </div>
          </section>

          <section className="card form-section" id="aquisicao" aria-labelledby="aquisicao-title">
            <div className="section-heading form-section-title">
              <span className="section-icon">
                <FileText size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">02 · Compra e documentação</p>
                <h2 id="aquisicao-title">Custos de aquisição</h2>
              </div>
            </div>
            <p className="muted form-section-description">
              Informe valores absolutos. Use zero quando o custo não se aplicar.
            </p>
            <div className="form-grid">
              {field("itbi", { label: "ITBI" })}
              {field("registry", { label: "Cartório e registro" })}
              {field("advisory", { label: "Assessoria e documentação" })}
              {field("acquisitionOther", { label: "Outros custos de aquisição" })}
            </div>
            <div className="form-section-subtotal">
              <span>Aquisição, incluindo a compra</span>
              <strong>{preview ? formatCurrency(preview.acquisition) : "—"}</strong>
            </div>
          </section>

          <section className="card form-section" id="reforma" aria-labelledby="reforma-title">
            <div className="section-heading form-section-title">
              <span className="section-icon">
                <Hammer size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">03 · Transformação do imóvel</p>
                <h2 id="reforma-title">Reforma e melhorias</h2>
              </div>
            </div>
            <div className="form-grid">
              {field("renovation", { label: "Valor estimado da reforma" })}
              {field("contingencyPercent", {
                label: "Reserva para imprevistos",
                kind: "percent",
                max: 100,
                help: "Percentual sobre a reforma base.",
              })}
              {field("furniture", { label: "Mobiliário" })}
              {field("renovationOther", { label: "Outros custos de reforma" })}
            </div>
            <div className="form-section-subtotal">
              <span>Reforma total, com reserva</span>
              <strong>{preview ? formatCurrency(preview.renovation) : "—"}</strong>
            </div>
          </section>

          <section
            className="card form-section"
            id="carregamento"
            aria-labelledby="carregamento-title"
          >
            <div className="section-heading form-section-title">
              <span className="section-icon">
                <Clock3 size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">04 · Durante a operação</p>
                <h2 id="carregamento-title">Prazo e carregamento</h2>
              </div>
            </div>
            <p className="muted form-section-description">
              Considere o período da compra até o recebimento da revenda.
            </p>
            <div className="form-grid">
              {field("months", {
                label: "Prazo estimado da operação",
                kind: "number",
                suffix: "meses",
                step: "1",
                min: 1,
                wide: true,
                required: true,
              })}
              {field("condoMonthly", { label: "Condomínio mensal" })}
              {field("iptuMonthly", {
                label: "IPTU mensal ou equivalente",
                help: "Se tiver o valor anual, informe o equivalente mensal.",
              })}
              {field("utilitiesMonthly", { label: "Energia, água e outros por mês" })}
              {field("holdingOtherMonthly", { label: "Outros custos mensais" })}
            </div>
            <div className="form-section-subtotal">
              <span>Carregamento no período</span>
              <strong>{preview ? formatCurrency(preview.holding) : "—"}</strong>
            </div>
          </section>

          <section className="card form-section" id="venda" aria-labelledby="venda-title">
            <div className="section-heading form-section-title">
              <span className="section-icon">
                <TrendingUp size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">05 · Saída da operação</p>
                <h2 id="venda-title">Revenda e custos da venda</h2>
              </div>
            </div>
            <div className="form-grid">
              {field("resalePrice", { label: "Preço de revenda esperado", required: true })}
              {field("brokeragePercent", {
                label: "Corretagem",
                kind: "percent",
                max: 99.99,
                help: "Percentual sobre o preço de revenda.",
              })}
              {field("saleOther", { label: "Outros custos da venda" })}
              {field("saleTaxes", {
                label: "Tributos da venda",
                help: "Informe sua própria estimativa em reais.",
              })}
            </div>
            <div className="notice form-tax-notice">
              <Info size={18} aria-hidden="true" />
              <p>
                Os tributos dependem da sua situação jurídica e fiscal. O FlipRadar usa o valor
                informado por você e apresenta uma estimativa financeira; não calcula impostos
                automaticamente.
              </p>
            </div>
            <div className="form-section-subtotal">
              <span>Custos totais da venda</span>
              <strong>{preview ? formatCurrency(preview.saleCosts) : "—"}</strong>
            </div>
          </section>

          {saveError ? (
            <div className="form-error-summary notice notice-error" role="alert">
              <CircleAlert size={19} aria-hidden="true" />
              <p>{saveError}</p>
            </div>
          ) : null}

          {conflict ? (
            <div className="form-error-summary notice notice-error" role="alert">
              <CircleAlert size={19} aria-hidden="true" />
              <div>
                <strong>Esta análise foi alterada em outro local.</strong>
                <p>Seu rascunho foi preservado. Escolha como deseja continuar.</p>
                <div className="form-actions conflict-actions">
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() =>
                      formRef.current?.querySelector<HTMLInputElement>("input")?.focus()
                    }
                    disabled={submitting}
                  >
                    Continuar revisando meu rascunho
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => {
                      if (
                        !window.confirm("Carregar a versão mais recente e descartar seu rascunho?")
                      )
                        return;
                      setValues(toFormValues(conflict.current.input));
                      setDraftBaseVersion(conflict.current.version);
                      setDraftAssumptions(conflict.current.assumptions);
                      setErrors({});
                      setConflict(null);
                    }}
                    disabled={submitting}
                  >
                    Carregar versão mais recente
                  </button>
                  <button
                    type="button"
                    className="button button-primary button-small"
                    disabled={submitting}
                    onClick={() => void saveDraft(conflict.current.version)}
                  >
                    Sobrescrever com meu rascunho
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          <div className="form-actions">
            {onCancel ? (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  if (!dirty || window.confirm("Descartar as alterações não salvas?")) onCancel();
                }}
                disabled={submitting}
              >
                Cancelar
              </button>
            ) : null}
            <button
              type="submit"
              className="button button-primary"
              disabled={submitting || Boolean(conflict)}
            >
              {submitting ? (
                <LoaderCircle className="spin" size={18} aria-hidden="true" />
              ) : (
                <Save size={18} aria-hidden="true" />
              )}
              {submitting
                ? "Salvando análise…"
                : initialAnalysis
                  ? "Salvar alterações"
                  : "Salvar análise"}
              {!submitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
            </button>
          </div>
        </div>

        <aside className="form-aside" aria-label="Resumo financeiro da análise">
          <div className="card form-summary">
            <div className="form-summary-heading">
              <span className="eyebrow">Visão da operação</span>
              <span className="tag">
                <span className="live-dot" />
                Ao vivo
              </span>
            </div>
            <h2>Os números da sua decisão.</h2>
            <p className="muted">O resumo acompanha os valores que você informa.</p>
            <div className="form-summary-total">
              <span>Investimento total</span>
              <strong className="metric-value">
                {preview ? formatCurrency(preview.investment) : "—"}
              </strong>
              <span className="field-help">Aquisição + reforma + carregamento</span>
            </div>
            <dl className="form-summary-list">
              <div className="form-summary-row">
                <dt>Aquisição</dt>
                <dd>{preview ? formatCurrency(preview.acquisition) : "—"}</dd>
              </div>
              <div className="form-summary-row">
                <dt>Reforma</dt>
                <dd>{preview ? formatCurrency(preview.renovation) : "—"}</dd>
              </div>
              <div className="form-summary-row">
                <dt>Carregamento</dt>
                <dd>{preview ? formatCurrency(preview.holding) : "—"}</dd>
              </div>
              <div className="form-summary-row">
                <dt>Custos da venda</dt>
                <dd>{preview ? formatCurrency(preview.saleCosts) : "—"}</dd>
              </div>
            </dl>
            <div className="form-summary-results">
              <div className="form-summary-row">
                <span>Lucro estimado</span>
                <strong>{preview ? formatCurrency(preview.profit) : "—"}</strong>
              </div>
              <div className="form-summary-row">
                <span>ROI da operação</span>
                <strong>{preview?.roi != null ? formatPercent(preview.roi) : "—"}</strong>
              </div>
              <div className="form-summary-row">
                <span>Margem sobre venda</span>
                <strong>{preview?.margin != null ? formatPercent(preview.margin) : "—"}</strong>
              </div>
            </div>
            {!preview ? (
              <p className="field-help">Revise os valores para atualizar a estimativa.</p>
            ) : null}
            <p className="form-summary-footnote">
              <Check size={15} aria-hidden="true" /> Cenários e sensibilidade disponíveis ao salvar.
            </p>
          </div>
          <p className="form-estimate-note">
            Estimativas para apoiar sua análise. Os resultados reais podem variar.
          </p>
        </aside>
      </div>
    </form>
  );
}
