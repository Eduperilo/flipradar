"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { getAuthCallbackUrl } from "@/lib/supabase/auth";
import { Logo } from "@/components/ui";

export function LoginForm({
  configured,
  authError,
  sessionExpired,
  returnTo,
}: {
  configured: boolean;
  authError: boolean;
  sessionExpired: boolean;
  returnTo: string;
}) {
  const router = useRouter();
  const [signUp, setSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    authError
      ? "O link de acesso expirou ou é inválido. Tente entrar novamente."
      : sessionExpired
        ? "Sua sessão expirou. Entre novamente para continuar."
        : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    try {
      const client = createClient();
      if (signUp) {
        const result = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: getAuthCallbackUrl(window.location.origin) },
        });
        if (result.error)
          throw new Error(
            "Não foi possível criar sua conta. Verifique os dados e tente novamente.",
          );
        if (!result.data.session) {
          setNotice("Confira seu e-mail para confirmar o cadastro e ativar sua conta.");
          return;
        }
      } else {
        const result = await client.auth.signInWithPassword({ email, password });
        if (result.error)
          throw new Error(
            "E-mail ou senha inválidos. Verifique também se seu e-mail já foi confirmado.",
          );
      }
      const response = await fetch("/auth/cloud", { method: "POST" });
      if (!response.ok) throw new Error("Não foi possível iniciar seu workspace. Tente novamente.");
      router.replace(returnTo);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível conectar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="login-page">
      <section className="login-story">
        <Logo light />
        <div className="login-story-content">
          <span className="hero-kicker">HOUSE FLIPPING, COM CLAREZA.</span>
          <h1>
            O próximo bom negócio
            <br />
            começa com
            <br />
            <em>bons números.</em>
          </h1>
          <p>
            Da compra à revenda, entenda cada custo
            <br />e decida com a sua própria estratégia.
          </p>
          <div className="login-preview">
            <div className="login-preview-top">
              <span>
                <ChartNoAxesCombined size={18} />
                Sua visão da oportunidade
              </span>
              <span className="tag">Simulação</span>
            </div>
            <div className="preview-bars">
              <div style={{ height: "45%" }} />
              <div style={{ height: "62%" }} />
              <div style={{ height: "84%" }} />
            </div>
            <div className="preview-labels">
              <span>Conservador</span>
              <span>Base</span>
              <span>Otimista</span>
            </div>
            <p>Três perspectivas. Uma decisão sua.</p>
          </div>
        </div>
        <span className="login-story-footer">COMPRA. REFORMA. REVENDA. VISÃO COMPLETA.</span>
      </section>
      <section className="login-form-panel">
        <div className="login-mobile-brand">
          <Logo />
        </div>
        <div className="login-form-content">
          <span className="eyebrow">SEU PRÓXIMO PASSO</span>
          <h2>{signUp ? "Crie seu espaço de análise." : "Bem-vindo ao seu radar."}</h2>
          <p className="page-description">
            {signUp
              ? "Organize oportunidades e transforme dados em decisões."
              : "Acesse suas análises e encontre novas possibilidades."}
          </p>
          <form onSubmit={submit}>
            <div className="field">
              <label className="field-label" htmlFor="email">
                E-mail
              </label>
              <div className="auth-input">
                <Mail size={17} />
                <input
                  className="input"
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                  required
                  disabled={!configured || loading}
                />
              </div>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="password">
                Senha
              </label>
              <div className="auth-input">
                <LockKeyhole size={17} />
                <input
                  className="input"
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={signUp ? "new-password" : "current-password"}
                  placeholder={signUp ? "Pelo menos 8 caracteres" : "Sua senha"}
                  minLength={signUp ? 8 : 1}
                  required
                  disabled={!configured || loading}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            {!signUp && configured && (
              <Link className="auth-forgot" href="/esqueci-senha">
                Esqueci minha senha
              </Link>
            )}
            {error && (
              <div className="notice notice-error" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="notice" role="status">
                {notice}
              </div>
            )}
            <button className="button button-primary auth-submit" disabled={!configured || loading}>
              {loading ? (
                <LoaderCircle size={17} className="spin" />
              ) : (
                <>
                  {signUp ? "Criar conta" : "Entrar no workspace"}
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>
          {configured ? (
            <p className="auth-toggle">
              {signUp ? "Já tem uma conta?" : "Seu primeiro acesso?"}
              <button
                onClick={() => {
                  setSignUp(!signUp);
                  setError(null);
                  setNotice(null);
                }}
              >
                {signUp ? "Entrar" : "Criar conta"}
              </button>
            </p>
          ) : (
            <p className="auth-config-note">
              O acesso por conta estará disponível quando o workspace estiver conectado ao Supabase.
              Por enquanto, explore a demonstração completa.
            </p>
          )}
          <div className="auth-divider">
            <span>CONHEÇA O FLIPRADAR</span>
          </div>
          <a href="/auth/demo" className="button button-secondary auth-demo">
            Explorar demonstração
            <ArrowUpRight size={17} />
          </a>
          <p className="auth-demo-caption">
            Sem cadastro. Dados fictícios, possibilidades reais de análise.
          </p>
        </div>
        <p className="login-legal">
          Estimativas financeiras para apoiar a sua decisão.
          <br />
          Sem classificação automática ou promessa de rendimento.
        </p>
      </section>
    </main>
  );
}
