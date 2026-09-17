import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ createServerClient: vi.fn(), getClaims: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.createServerClient }));

import { config, proxy } from "@/proxy";

describe("proteção das rotas privadas (mock)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fictitious-public-key");
    mocks.createServerClient.mockReturnValue({ auth: { getClaims: mocks.getClaims } });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("redireciona sessão ausente para login", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: null }, error: null });
    const response = await proxy(new NextRequest("http://127.0.0.1:3000/dashboard"));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
  });

  it("protege comparar antes de carregar o workspace e preserva retorno interno", async () => {
    expect(config.matcher).toContain("/comparar/:path*");
    mocks.getClaims.mockResolvedValue({ data: { claims: null }, error: null });
    const response = await proxy(
      new NextRequest("http://127.0.0.1:3000/comparar?ids=imovel-a,imovel-b"),
    );
    const location = new URL(response.headers.get("location")!);
    expect(response.status).toBe(307);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/comparar?ids=imovel-a,imovel-b");
  });

  it("libera uma sessão com claims válidos", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-a" } }, error: null });
    const response = await proxy(new NextRequest("http://127.0.0.1:3000/analises"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("permite workspace demo sem transformar o cookie em autenticação cloud", async () => {
    const response = await proxy(
      new NextRequest("http://127.0.0.1:3000/dashboard", {
        headers: { cookie: "flipradar-demo=1" },
      }),
    );
    expect(response.status).toBe(200);
    expect(mocks.createServerClient).not.toHaveBeenCalled();
  });
});
