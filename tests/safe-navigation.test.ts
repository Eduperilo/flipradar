import { describe, expect, it } from "vitest";
import { safeWorkspaceDestination, sessionExpiredLoginUrl } from "@/lib/safe-navigation";

describe("destino interno após autenticação", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/analises/abc?edit=1", "/analises/abc?edit=1"],
    ["/comparar?ids=a,b", "/comparar?ids=a,b"],
  ])("aceita %s", (value, expected) => {
    expect(safeWorkspaceDestination(value)).toBe(expected);
  });

  it.each([
    "https://evil.example/roubo",
    "//evil.example/roubo",
    "/auth/callback",
    "/login",
    "javascript:alert(1)",
  ])("recusa destino externo ou público %s", (value) => {
    expect(safeWorkspaceDestination(value)).toBe("/dashboard");
  });

  it("gera login de sessão expirada com retorno codificado", () => {
    expect(sessionExpiredLoginUrl("/analises/abc?edit=1")).toBe(
      "/login?session=expired&next=%2Fanalises%2Fabc%3Fedit%3D1",
    );
  });
});
