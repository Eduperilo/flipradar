import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { GET, POST } from "@/app/api/analyses/route";
import { GET as getAnalysisRoute, DELETE, PUT } from "@/app/api/analyses/[id]/route";
import { ApiError, assertSameOrigin, parsePayload } from "@/lib/supabase/api";
import { demoAnalysis } from "@/lib/demo-data";

function request(body: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/analyses", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin },
    body: JSON.stringify(body),
  });
}

describe("validação e autenticação da API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fictitious-public-key");
    mocks.createClient.mockResolvedValue({
      auth: { getUser: mocks.getUser },
      from: mocks.from,
      rpc: mocks.rpc,
    });
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "10000000-0000-4000-8000-000000000001" } },
      error: null,
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("retorna 503 sem configuração, sem acessar demo ou banco", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const response = await GET();
    expect(response.status).toBe(503);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("exige usuário autenticado antes de consultar registros", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await GET();
    expect(response.status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("exige autenticação em todos os endpoints cloud", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const context = { params: Promise.resolve({ id: demoAnalysis.id }) };
    const payload = { input: demoAnalysis.input, assumptions: demoAnalysis.assumptions };
    const responses = await Promise.all([
      GET(),
      POST(request(payload)),
      getAnalysisRoute(
        new Request(`http://localhost:3000/api/analyses/${demoAnalysis.id}`),
        context,
      ),
      PUT(
        new Request(`http://localhost:3000/api/analyses/${demoAnalysis.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify(payload),
        }),
        context,
      ),
      DELETE(
        new Request(`http://localhost:3000/api/analyses/${demoAnalysis.id}`, {
          method: "DELETE",
          headers: { origin: "http://localhost:3000" },
        }),
        context,
      ),
    ]);
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401, 401]);
  });

  it("cookie demo não autoriza gravação na conta", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const req = request({ input: demoAnalysis.input, assumptions: demoAnalysis.assumptions });
    req.headers.set("Cookie", "flipradar-demo=1");
    expect((await POST(req)).status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("bloqueia requisição mutável de outra origem", async () => {
    const response = await POST(request({}, "https://attacker.example.invalid"));
    expect(response.status).toBe(403);
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(() => assertSameOrigin(request({}, "https://attacker.example.invalid"))).toThrow(
      ApiError,
    );
  });

  it("aceita a equivalência restrita entre localhost e 127.0.0.1", () => {
    expect(() => assertSameOrigin(request({}, "http://127.0.0.1:3000"))).not.toThrow();
  });

  it("recusa tentativa de injetar proprietário no payload", async () => {
    const response = await POST(
      request({
        input: demoAnalysis.input,
        assumptions: demoAnalysis.assumptions,
        user_id: "10000000-0000-4000-8000-000000000002",
      }),
    );
    expect(response.status).toBe(422);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("recusa análise inválida antes de gravar", async () => {
    const response = await POST(
      request({
        input: { ...demoAnalysis.input, months: 0 },
        assumptions: demoAnalysis.assumptions,
      }),
    );
    expect(response.status).toBe(422);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("não expõe mensagens internas do provedor", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { message: "secret/internal/debug", code: "XX000" },
    });
    const response = await POST(
      request({ input: demoAnalysis.input, assumptions: demoAnalysis.assumptions }),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret/internal/debug");
    expect(mocks.rpc).toHaveBeenCalledWith("save_analysis", {
      p_id: null,
      p_input: demoAnalysis.input,
      p_assumptions: demoAnalysis.assumptions,
    });
  });

  it("retorna 404 para identificador inválido sem consulta", async () => {
    const response = await getAnalysisRoute(
      new Request("http://localhost:3000/api/analyses/invalid"),
      { params: Promise.resolve({ id: "invalid" }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("aplica o proprietário autenticado às leituras e nunca aceita um proprietário do cliente", async () => {
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      then: (resolve: (value: unknown) => void) => resolve({ data: [], error: null }),
    };
    mocks.from.mockReturnValue(query);
    const response = await getAnalysisRoute(
      new Request(`http://localhost:3000/api/analyses/${demoAnalysis.id}`),
      { params: Promise.resolve({ id: demoAnalysis.id }) },
    );
    expect(response.status).toBe(404);
    expect(query.eq).toHaveBeenCalledWith("user_id", "10000000-0000-4000-8000-000000000001");
    expect(query.eq).toHaveBeenCalledWith("id", demoAnalysis.id);

    const malicious = {
      input: demoAnalysis.input,
      assumptions: demoAnalysis.assumptions,
      user_id: "10000000-0000-4000-8000-000000000002",
    };
    const update = await PUT(request(malicious), {
      params: Promise.resolve({ id: demoAnalysis.id }),
    });
    expect(update.status).toBe(422);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("limita também as consultas de exclusão ao usuário autenticado", async () => {
    const query = {
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    mocks.from.mockReturnValue(query);
    const response = await DELETE(
      new Request("http://localhost:3000/api/analyses/id", { method: "DELETE" }),
      { params: Promise.resolve({ id: demoAnalysis.id }) },
    );
    expect(response.status).toBe(404);
    expect(query.eq).toHaveBeenCalledWith("user_id", "10000000-0000-4000-8000-000000000001");
  });

  it("recusa JSON malformado, tipos incorretos e bodies maiores que 32 KiB", async () => {
    await expect(
      parsePayload(
        new Request("http://localhost:3000/api/analyses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{",
        }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      parsePayload(
        new Request("http://localhost:3000/api/analyses", {
          method: "POST",
          body: "x",
        }),
      ),
    ).rejects.toMatchObject({ status: 415 });
    await expect(parsePayload(request({ field: "x".repeat(33_000) }))).rejects.toMatchObject({
      status: 413,
    });
  });
});
