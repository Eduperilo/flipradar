"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  CircleHelp,
  FileBarChart2,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { Logo } from "@/components/ui";
import type { DataMode } from "@/lib/repository";

const navigation = [
  { href: "/dashboard", label: "Visão geral", icon: LayoutDashboard },
  { href: "/analises", label: "Minhas análises", icon: FileBarChart2 },
  { href: "/comparar", label: "Comparar", icon: GitCompareArrows },
  { href: "/analises/nova", label: "Nova análise", icon: Plus },
];
const mobileQuery = "(max-width: 800px)";
function subscribeMobile(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const getMobileSnapshot = () => window.matchMedia(mobileQuery).matches;
const getServerMobileSnapshot = () => false;

export function AppShell({ mode, children }: { mode: DataMode; children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const mobile = useSyncExternalStore(subscribeMobile, getMobileSnapshot, getServerMobileSnapshot);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  function closeMenu(restoreFocus = true) {
    setMenuOpen(false);
    if (mobile && restoreFocus) menuTrigger.current?.focus();
  }
  useEffect(() => {
    if (mobile && menuOpen) sidebar.current?.querySelector<HTMLAnchorElement>("a")?.focus();
  }, [mobile, menuOpen]);
  const current =
    pathname === "/dashboard"
      ? "Visão geral"
      : pathname === "/analises/nova"
        ? "Nova análise"
        : pathname === "/comparar"
          ? "Comparar oportunidades"
          : pathname === "/analises"
            ? "Minhas análises"
            : "Detalhes da análise";
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Pular para o conteúdo
      </a>
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Fechar navegação"
          onClick={() => closeMenu()}
        />
      )}
      <aside
        id="workspace-navigation"
        ref={sidebar}
        inert={mobile && !menuOpen}
        className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}
        onKeyDown={(event) => {
          if (mobile && menuOpen && event.key === "Escape") {
            event.preventDefault();
            closeMenu();
          }
        }}
      >
        <Link
          className="brand-link"
          href="/dashboard"
          aria-label="FlipRadar, início"
          onClick={() => closeMenu(false)}
        >
          <Logo />
        </Link>
        <p className="sidebar-label">WORKSPACE</p>
        <nav aria-label="Navegação principal">
          {navigation.map((item) => {
            const active =
              pathname === item.href ||
              (item.href === "/analises" &&
                pathname.startsWith("/analises/") &&
                pathname !== "/analises/nova");
            return (
              <Link
                key={item.href}
                className={`nav-item ${active ? "active" : ""}`}
                href={item.href}
                onClick={() => closeMenu(false)}
              >
                <item.icon size={19} strokeWidth={1.7} />
                {item.label}
                {active && <span className="nav-active-dot" />}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="note-icon">
              <BarChart3 size={20} />
            </span>
            <h3>Clareza para decidir.</h3>
            <p>Os números da sua próxima operação, no mesmo lugar.</p>
            <button className="text-link" onClick={() => help.current?.showModal()}>
              Entenda os cálculos
              <ArrowUpRight size={14} />
            </button>
          </div>
          <button className="nav-item help-button" onClick={() => help.current?.showModal()}>
            <CircleHelp size={18} />
            Como funciona
          </button>
          <form action="/auth/logout" method="post">
            <button className="nav-item logout-button" type="submit">
              <LogOut size={18} />
              {mode === "demo" ? "Sair da demonstração" : "Sair da conta"}
            </button>
          </form>
          <div className="sidebar-footer">
            <span className="small-brand">F</span>
            <div>
              <strong>{mode === "demo" ? "Workspace de demonstração" : "Meu workspace"}</strong>
              <span>
                {mode === "demo" ? "Dados salvos neste navegador" : "Sua conta FlipRadar"}
              </span>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              ref={menuTrigger}
              className="icon-button mobile-menu"
              aria-label="Abrir navegação"
              aria-expanded={menuOpen}
              aria-controls="workspace-navigation"
              onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
            >
              <Menu size={22} />
            </button>
            <span className="breadcrumb-root">Workspace</span>
            <ChevronRight size={13} />
            <span>{current}</span>
          </div>
          <div className="topbar-right">
            <span className={`mode-badge ${mode === "demo" ? "demo-badge" : ""}`}>
              <span />
              {mode === "demo" ? "Modo demonstração" : "Workspace pessoal"}
            </span>
            <span className="avatar" aria-label="Workspace">
              {mode === "demo" ? "DE" : "FR"}
            </span>
          </div>
        </header>
        <main id="main" className="main-content" tabIndex={-1}>
          {children}
        </main>
        <footer className="app-footer">
          <span>
            FlipRadar <span className="footer-separator">/</span> Inteligência nos números.
            Confiança na decisão.
          </span>
          <span>
            <ShieldCheck size={13} />
            Estimativas, sem promessa de rendimento.
          </span>
        </footer>
      </div>
      <dialog aria-label="Como funcionam os cálculos" ref={help} className="help-dialog">
        <div className="dialog-heading">
          <Logo />
          <button
            className="icon-button"
            aria-label="Fechar explicação"
            onClick={() => help.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <h2>Conheça os números da operação</h2>
        <p>
          O investimento reúne compra, aquisição, reforma e carregamento. O lucro desconta também
          corretagem, tributos informados e demais despesas de venda.
        </p>
        <dl className="help-definitions">
          <dt>ROI</dt>
          <dd>
            Lucro operacional ÷ capital necessário × 100. Inclui os custos da venda no capital
            considerado.
          </dd>
          <dt>Capital necessário</dt>
          <dd>
            Investimento + despesas da venda: uma reserva conservadora para toda a operação, sem
            considerar financiamento.
          </dd>
          <dt>Preço de equilíbrio</dt>
          <dd>Revenda mínima para cobrir os custos, incluindo a corretagem percentual.</dd>
          <dt>Compra máxima</dt>
          <dd>
            Preço de compra que atende ao ROI desejado, mantendo os demais custos e a revenda
            constantes.
          </dd>
        </dl>
        <div className="notice">
          Este é um simulador financeiro. Tributos devem ser informados por você e dependem da sua
          situação jurídica e fiscal. A estimativa anualizada não é uma promessa de rendimento.
        </div>
        <button className="button button-primary" onClick={() => help.current?.close()}>
          Entendi
        </button>
      </dialog>
    </div>
  );
}
