import { describe, expect, it } from "vitest";
import {
  authCallbackDestination,
  canonicalizeLocalOrigin,
  getAuthCallbackUrl,
  getPasswordRecoveryUrl,
  hasAuthError,
} from "@/lib/supabase/auth";

describe("URLs e erros de autenticação", () => {
  it("canoniza localhost para o host local documentado", () => {
    expect(getAuthCallbackUrl("http://localhost:3000")).toBe("http://127.0.0.1:3000/auth/callback");
  });

  it("preserva 127.0.0.1 e origens HTTPS de produção", () => {
    expect(getAuthCallbackUrl("http://127.0.0.1:3000")).toBe("http://127.0.0.1:3000/auth/callback");
    expect(getAuthCallbackUrl("https://app.flipradar.com.br")).toBe(
      "https://app.flipradar.com.br/auth/callback",
    );
  });

  it("considera apenas os dois nomes de loopback equivalentes", () => {
    expect(canonicalizeLocalOrigin("http://localhost:3000/path")).toBe("http://127.0.0.1:3000");
    expect(canonicalizeLocalOrigin("http://127.0.0.1:3000/path")).toBe("http://127.0.0.1:3000");
    expect(canonicalizeLocalOrigin("https://app.flipradar.com.br/path")).toBe(
      "https://app.flipradar.com.br",
    );
  });

  it("reconhece erros próprios e erros retornados pelo Supabase", () => {
    expect(hasAuthError({ error: "auth" })).toBe(true);
    expect(hasAuthError({ error_code: "otp_expired" })).toBe(true);
    expect(hasAuthError({})).toBe(false);
  });

  it("gera recuperação pelo callback e impede destino arbitrário", () => {
    expect(getPasswordRecoveryUrl("http://localhost:3000")).toBe(
      "http://127.0.0.1:3000/auth/callback?next=%2Fredefinir-senha",
    );
    expect(authCallbackDestination("/redefinir-senha")).toBe("/redefinir-senha");
    expect(authCallbackDestination("https://attacker.example")).toBe("/dashboard");
    expect(authCallbackDestination("//attacker.example")).toBe("/dashboard");
  });
});
