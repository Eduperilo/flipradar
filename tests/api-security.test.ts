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
import { ApiError, assertSameOrigin, parseIfMatch, parsePayload } from "@/lib/supabase/api";
import { demoAnalysis } from "@/lib/demo-data";

function request(body: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/analyses", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin },
    body: JSON.stringify(body),
  });
}

function mockCurrentAnalysis(version = 1) {
  mocks.rpc.mockImplementation(async (name: string) => ({
    data: name === "read_analyses_v2" ? [snapshot(version)] : snapshot(version),
    error: null,
  }));
  const analysisQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    then: (resolve: (value: unknown) => void) =>
      resolve({
        data: [
          {
            id: demoAnalysis.id,
            input: demoAnalysis.input,
            version,
            created_at: demoAnalysis.createdAt,
            updated_at: demoAnalysis.updatedAt,
          },
        ],
        error: null,
      }),
  };
  const assumptionsQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    in: vi.fn().mockResolvedValue({
      data: [{ analysis_id: demoAnalysis.id, assumptions: demoAnalysis.assumptions }],
      error: null,
    }),
  };
  mocks.from.mockImplementation((table: string) =>
    table === "analyses" ? analysisQuery : assumptionsQuery,
  );
}

function snapshot(version: number) {
  return {
    id: demoAnalysis.id,
    version,
    input: demoAnalysis.input,
    assumptions: demoAnalysis.assumptions,
    created_at: demoAnalysis.createdAt,
    updated_at: demoAnalysis.updatedAt,
  };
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
    expect(mocks.rpc).toHaveBeenCalledWith("save_analysis_v2", {
      p_id: null,
      p_expected_version: null,
      p_input: demoAnalysis.input,
      p_assumptions: demoAnalysis.assumptions,
    });
  });

  it("valida If-Match estritamente", () => {
    expect(parseIfMatch(new Request("http://localhost", { headers: { "If-Match": '"4"' } }))).toBe(
      4,
    );
    expect(() => parseIfMatch(new Request("http://localhost"))).toThrowError(
      expect.objectContaining({ status: 428 }),
    );
    for (const value of ["4", 'W/"4"', '"0"', '"-1"', '"1.5"', '"999999999999"']) {
      expect(() =>
        parseIfMatch(new Request("http://localhost", { headers: { "If-Match": value } })),
      ).toThrowError(expect.objectContaining({ status: 400 }));
    }
  });

  it("exige precondição em PUT e DELETE", async () => {
    const context = { params: Promise.resolve({ id: demoAnalysis.id }) };
    const payload = { input: demoAnalysis.input, assumptions: demoAnalysis.assumptions };
    const update = await PUT(request(payload), context);
    const removal = await DELETE(
      new Request(`http://localhost:3000/api/analyses/${demoAnalysis.id}`, {
        method: "DELETE",
        headers: { origin: "http://localhost:3000" },
      }),
      context,
    );
    expect(update.status).toBe(428);
    expect(removal.status).toBe(428);
  });

  it("cria sem precondição e atualiza com If-Match", async () => {
    mockCurrentAnalysis(1);
    const payload = { input: demoAnalysis.input, assumptions: demoAnalysis.assumptions };
    const created = await POST(request(payload));
    expect(created.status).toBe(201);
    expect(mocks.rpc).toHaveBeenCalledWith("save_analysis_v2", {
      p_id: null,
      p_expected_version: null,
      p_input: demoAnalysis.input,
      p_assumptions: demoAnalysis.assumptions,
    });

    mockCurrentAnalysis(2);
    const updateRequest = request(payload);
    updateRequest.headers.set("If-Match", '"1"');
    const updated = await PUT(updateRequest, {
      params: Promise.resolve({ id: demoAnalysis.id }),
    });
    expect(updated.status).toBe(200);
    expect(mocks.rpc).toHaveBeenLastCalledWith("save_analysis_v2", {
      p_id: demoAnalysis.id,
      p_expected_version: 1,
      p_input: demoAnalysis.input,
      p_assumptions: demoAnalysis.assumptions,
    });
    expect((await updated.json()).version).toBe(2);
  });

  it("POST e PUT retornam a própria gravação sem leitura posterior", async () => {
    mocks.from.mockImplementation(() => {
      throw new Error("Leitura indisponível");
    });
    for (const method of ["POST", "PUT"]) {
      mocks.rpc.mockReset();
      mocks.rpc.mockImplementation(async (name: string) => {
        if (name !== "save_analysis_v2") throw new Error("Leitura posterior proibida");
        return { data: snapshot(2), error: null };
      });
      const req = request({ input: demoAnalysis.input, assumptions: demoAnalysis.assumptions });
      req.headers.set("If-Match", '"1"');
      const response =
        method === "POST"
          ? await POST(req)
          : await PUT(req, {
              params: Promise.resolve({ id: demoAnalysis.id }),
            });
      expect(response.status).toBe(method === "POST" ? 201 : 200);
      expect(await response.json()).toMatchObject({ version: 2, input: demoAnalysis.input });
      expect(mocks.rpc).toHaveBeenCalledTimes(1);
      expect(mocks.from).not.toHaveBeenCalled();
    }
  });

  it("conflito seguido de exclusão retorna 404 sem expor dados", async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: null, error: { code: "40001" } })
      .mockResolvedValueOnce({ data: [], error: null });
    const req = request({ input: demoAnalysis.input, assumptions: demoAnalysis.assumptions });
    req.headers.set("If-Match", '"1"');
    const response = await PUT(req, { params: Promise.resolve({ id: demoAnalysis.id }) });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Análise não encontrada." });
  });

  it("retorna 409 estável com o snapshot atual e não expõe SQL", async () => {
    mockCurrentAnalysis(2);
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "40001", message: "internal SQL detail" },
    });
    const updateRequest = request({
      input: demoAnalysis.input,
      assumptions: demoAnalysis.assumptions,
    });
    updateRequest.headers.set("If-Match", '"1"');
    const response = await PUT(updateRequest, {
      params: Promise.resolve({ id: demoAnalysis.id }),
    });
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body).toMatchObject({
      error: "Esta análise foi alterada em outro local.",
      code: "VERSION_CONFLICT",
      current: { id: demoAnalysis.id, version: 2 },
    });
    expect(JSON.stringify(body)).not.toContain("internal SQL detail");
  });

  it("exclui com a versão atual", async () => {
    mocks.rpc.mockResolvedValue({ data: demoAnalysis.id, error: null });
    const response = await DELETE(
      new Request(`http://localhost:3000/api/analyses/${demoAnalysis.id}`, {
        method: "DELETE",
        headers: { origin: "http://localhost:3000", "If-Match": '"1"' },
      }),
      { params: Promise.resolve({ id: demoAnalysis.id }) },
    );
    expect(response.status).toBe(204);
  });

  it("retorna conflito estável no DELETE com o snapshot atual", async () => {
    mockCurrentAnalysis(2);
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "40001", message: "delete from secret_table" },
    });
    const response = await DELETE(
      new Request(`http://localhost:3000/api/analyses/${demoAnalysis.id}`, {
        method: "DELETE",
        headers: { origin: "http://localhost:3000", "If-Match": '"1"' },
      }),
      { params: Promise.resolve({ id: demoAnalysis.id }) },
    );
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body).toMatchObject({
      error: "Esta análise foi alterada em outro local.",
      code: "VERSION_CONFLICT",
      current: { id: demoAnalysis.id, version: 2 },
    });
    expect(JSON.stringify(body)).not.toContain("secret_table");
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
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    const response = await getAnalysisRoute(
      new Request(`http://localhost:3000/api/analyses/${demoAnalysis.id}`),
      { params: Promise.resolve({ id: demoAnalysis.id }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.rpc).toHaveBeenCalledWith("read_analyses_v2", { p_id: demoAnalysis.id });
    expect(mocks.from).not.toHaveBeenCalled();
    mocks.rpc.mockClear();

    const malicious = {
      input: demoAnalysis.input,
      assumptions: demoAnalysis.assumptions,
      user_id: "10000000-0000-4000-8000-000000000002",
    };
    const maliciousRequest = request(malicious);
    maliciousRequest.headers.set("If-Match", '"1"');
    const update = await PUT(maliciousRequest, {
      params: Promise.resolve({ id: demoAnalysis.id }),
    });
    expect(update.status).toBe(422);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("exclui somente pela RPC autenticada e versionada", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "P0002" } });
    const response = await DELETE(
      new Request("http://localhost:3000/api/analyses/id", {
        method: "DELETE",
        headers: { "If-Match": '"1"' },
      }),
      { params: Promise.resolve({ id: demoAnalysis.id }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.rpc).toHaveBeenCalledWith("delete_analysis_v2", {
      p_id: demoAnalysis.id,
      p_expected_version: 1,
    });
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
