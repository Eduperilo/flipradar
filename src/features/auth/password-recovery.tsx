"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, KeyRound, LoaderCircle, Mail } from "lucide-react";
import { Logo } from "@/components/ui";
import { getPasswordRecoveryUrl } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/browser";

export function ForgotPasswordForm({ configured }: { configured: boolean }) {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email, {
        redirectTo: getPasswordRecoveryUrl(window.location.origin),
      });
      if (error) throw error;
      setSent(true);
    } catch {
      setError("Não foi possível enviar a solicitação agora. Tente novamente em instantes.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="standalone-auth">
      <section className="card recovery-card">
        <Logo />
        <span className="eyebrow">RECUPERAR ACESSO</span>
        <h1>Redefina sua senha</h1>
        <p>
          Informe seu e-mail. Se houver uma conta correspondente, enviaremos as próximas instruções.
        </p>
        {sent ? (
          <div className="notice" role="status">
            Confira sua caixa de entrada e também a pasta de spam.
          </div>
        ) : (
          <form onSubmit={submit}>
            <label className="field">
              <span className="field-label">E-mail</span>
              <span className="auth-input">
                <Mail size={17} />
                <input
                  className="input"
                  id="recovery-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={!configured || loading}
                />
              </span>
            </label>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-primary" disabled={!configured || loading}>
              {loading ? <LoaderCircle className="spin" size={17} /> : <KeyRound size={17} />}Enviar
              instruções
            </button>
          </form>
        )}
        <Link className="text-link" href="/login">
          <ArrowLeft size={14} />
          Voltar ao login
        </Link>
      </section>
    </main>
  );
}

export function ResetPasswordForm({ configured }: { configured: boolean }) {
  const [loading, setLoading] = useState(false),
    [done, setDone] = useState(false),
    [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(event.currentTarget),
      password = String(form.get("password") ?? ""),
      confirmation = String(form.get("confirmation") ?? "");
    if (password.length < 8) {
      setError("Use pelo menos 8 caracteres.");
      setLoading(false);
      return;
    }
    if (password !== confirmation) {
      setError("As senhas não coincidem.");
      setLoading(false);
      return;
    }
    try {
      const client = createClient();
      const session = await client.auth.getSession();
      if (!session.data.session) throw new Error("missing session");
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
    } catch {
      setError("O link não é válido ou expirou. Solicite uma nova recuperação.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="standalone-auth">
      <section className="card recovery-card">
        <Logo />
        <span className="eyebrow">NOVO ACESSO</span>
        <h1>Crie uma nova senha</h1>
        <p>Use uma senha exclusiva com pelo menos oito caracteres.</p>
        {done ? (
          <>
            <div className="notice" role="status">
              Senha atualizada com sucesso.
            </div>
            <Link className="button button-primary" href="/login">
              Entrar no FlipRadar
              <ArrowRight size={16} />
            </Link>
          </>
        ) : (
          <form onSubmit={submit}>
            <label className="field">
              <span className="field-label">Nova senha</span>
              <input
                className="input"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                disabled={!configured || loading}
              />
            </label>
            <label className="field">
              <span className="field-label">Confirmar nova senha</span>
              <input
                className="input"
                name="confirmation"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                disabled={!configured || loading}
              />
            </label>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-primary" disabled={!configured || loading}>
              {loading ? <LoaderCircle className="spin" size={17} /> : <KeyRound size={17} />}
              Atualizar senha
            </button>
          </form>
        )}
        <Link className="text-link" href="/esqueci-senha">
          <ArrowLeft size={14} />
          Solicitar outro link
        </Link>
      </section>
    </main>
  );
}
