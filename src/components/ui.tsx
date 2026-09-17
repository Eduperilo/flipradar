import Link from "next/link";
import { ArrowUpRight, Building2, LoaderCircle, Plus, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`logo ${light ? "logo-light" : ""}`}>
      <span className="logo-symbol" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>
        flip<span className="logo-thin">radar</span>
        <span className="logo-dot">.</span>
      </span>
    </span>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function NewAnalysisButton({ children = "Analisar novo imóvel" }: { children?: ReactNode }) {
  return (
    <Link className="button button-primary" href="/analises/nova">
      <Plus size={17} />
      {children}
    </Link>
  );
}
export function LoadingState() {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle className="spin" size={24} />
      <span>Preparando suas análises…</span>
      <div className="skeleton-grid">
        {[0, 1, 2, 3].map((i) => (
          <div className="skeleton" key={i} />
        ))}
      </div>
    </div>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="error-state card" role="alert">
      <h2>Não foi possível carregar os dados</h2>
      <p>{message}</p>
      {retry && (
        <button className="button button-secondary" onClick={retry}>
          <RefreshCw size={16} />
          Tentar novamente
        </button>
      )}
    </div>
  );
}
export function EmptyState({ search = false }: { search?: boolean }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Building2 size={30} />
      </span>
      <h2>{search ? "Nenhuma análise encontrada" : "Sua próxima oportunidade começa aqui"}</h2>
      <p>
        {search
          ? "Experimente buscar por outro nome, cidade ou bairro."
          : "Reúna os números do imóvel e descubra como cada custo impacta a operação."}
      </p>
      {!search && <NewAnalysisButton />}
      {!search && (
        <ol className="onboarding-steps">
          <li>
            <strong>1</strong>Cadastre o imóvel
          </li>
          <li>
            <strong>2</strong>Informe todos os custos
          </li>
          <li>
            <strong>3</strong>Compare os cenários
          </li>
          <li>
            <strong>4</strong>Descubra seu limite de compra
          </li>
        </ol>
      )}
    </div>
  );
}
export function MetricCard({
  label,
  value,
  caption,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  caption: string;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`metric-card card ${accent ? "metric-accent" : ""}`}>
      <div className="metric-top">
        <span>{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <div className="metric-value">{value}</div>
      <p className="metric-caption">{caption}</p>
    </div>
  );
}
export function SectionHeading({
  title,
  description,
  link,
}: {
  title: string;
  description?: string;
  link?: { href: string; label: string };
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {link && (
        <Link className="text-link" href={link.href}>
          {link.label}
          <ArrowUpRight size={15} />
        </Link>
      )}
    </div>
  );
}
