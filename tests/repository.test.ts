import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoAnalysis } from "@/lib/demo-data";
import {
  AnalysisConflictError,
  DEMO_STORAGE_KEY,
  deleteAnalysis,
  getAnalysis,
  listAnalyses,
  resetDemoData,
  saveAnalysis,
} from "@/lib/repository";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe("persistência de demonstração", () => {
  let storage: Storage;

  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
    let queue = Promise.resolve();
    vi.stubGlobal("navigator", {
      locks: {
        request: (_name: string, _options: unknown, action: () => unknown) => {
          const result = queue.then(action);
          queue = result.then(
            () => undefined,
            () => undefined,
          );
          return result;
        },
      },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("cria os dados fictícios uma única vez e persiste o envelope versionado", async () => {
    expect(await listAnalyses("demo")).toEqual([demoAnalysis]);
    expect(await listAnalyses("demo")).toHaveLength(1);
    expect(JSON.parse(storage.getItem(DEMO_STORAGE_KEY)!)).toMatchObject({ version: 1 });
  });

  it("salva, relê, atualiza e exclui sem recriar análises removidas", async () => {
    const created = await saveAnalysis(
      "demo",
      { ...demoAnalysis.input, name: "Casa de teste" },
      demoAnalysis.assumptions,
    );
    expect(created.id).not.toBe(demoAnalysis.id);
    expect(created.isDemo).toBe(true);
    expect(await getAnalysis("demo", created.id)).toEqual(created);
    const updated = await saveAnalysis(
      "demo",
      { ...created.input, purchasePrice: 200_000 },
      created.assumptions,
      { id: created.id, expectedVersion: created.version },
    );
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.input.purchasePrice).toBe(200_000);
    await deleteAnalysis("demo", { id: created.id, expectedVersion: updated.version });
    await deleteAnalysis("demo", { id: demoAnalysis.id, expectedVersion: demoAnalysis.version });
    expect(await listAnalyses("demo")).toEqual([]);
    expect(await getAnalysis("demo", created.id)).toBeNull();
  });

  it("duplica como novo registro sem alterar a análise original", async () => {
    const [original] = await listAnalyses("demo");
    const copy = await saveAnalysis(
      "demo",
      { ...original.input, name: `${original.input.name} — cópia` },
      original.assumptions,
    );
    expect(copy.id).not.toBe(original.id);
    expect(copy.createdAt).not.toBe("");
    expect(copy.input.name).toContain("cópia");
    expect((await getAnalysis("demo", original.id))?.input.name).toBe(original.input.name);
    expect(await listAnalyses("demo")).toHaveLength(2);
  });

  it("recusa valores inválidos antes de escrever no armazenamento", async () => {
    await expect(
      saveAnalysis("demo", { ...demoAnalysis.input, purchasePrice: -1 }, demoAnalysis.assumptions),
    ).rejects.toThrow();
    expect(storage.length).toBe(0);
  });

  it("preserva dados locais corrompidos até restauração explícita", async () => {
    storage.setItem(DEMO_STORAGE_KEY, "dados corrompidos");
    await expect(listAnalyses("demo")).rejects.toThrow("preservados");
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBe("dados corrompidos");
    expect(await resetDemoData()).toEqual([demoAnalysis]);
    expect(await listAnalyses("demo")).toEqual([demoAnalysis]);
  });

  it("recusa versões desconhecidas do armazenamento", async () => {
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ version: 2, analyses: [demoAnalysis] }));
    await expect(listAnalyses("demo")).rejects.toThrow("não puderam ser lidos");
  });

  it("não sobrescreve dados ao tentar atualizar um registro inexistente", async () => {
    await listAnalyses("demo");
    const previous = storage.getItem(DEMO_STORAGE_KEY);
    await expect(
      saveAnalysis("demo", demoAnalysis.input, demoAnalysis.assumptions, {
        id: "inexistente",
        expectedVersion: 1,
      }),
    ).rejects.toThrow("não encontrada");
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(previous);
  });

  it("migra dados demo antigos para versão 1 e impede update/delete obsoletos", async () => {
    const legacy = Object.fromEntries(
      Object.entries(demoAnalysis).filter(([key]) => key !== "version"),
    );
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ version: 1, analyses: [legacy] }));
    const [tabA] = await listAnalyses("demo");
    const [tabB] = await listAnalyses("demo");
    expect(tabA.version).toBe(1);
    const updated = await saveAnalysis(
      "demo",
      { ...tabA.input, purchasePrice: 210_000 },
      tabA.assumptions,
      { id: tabA.id, expectedVersion: tabA.version },
    );
    expect(updated.version).toBe(2);
    await expect(
      saveAnalysis("demo", { ...tabB.input, purchasePrice: 190_000 }, tabB.assumptions, {
        id: tabB.id,
        expectedVersion: tabB.version,
      }),
    ).rejects.toBeInstanceOf(AnalysisConflictError);
    await expect(
      deleteAnalysis("demo", { id: tabB.id, expectedVersion: tabB.version }),
    ).rejects.toBeInstanceOf(AnalysisConflictError);
    expect((await getAnalysis("demo", tabA.id))?.input.purchasePrice).toBe(210_000);
  });

  it("informa falha de gravação em vez de retornar sucesso", async () => {
    await listAnalyses("demo");
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    await expect(
      saveAnalysis("demo", demoAnalysis.input, demoAnalysis.assumptions),
    ).rejects.toThrow("Não foi possível salvar");
  });

  it("serializa duas atualizações simultâneas e preserva registros diferentes", async () => {
    const [original] = await listAnalyses("demo");
    const results = await Promise.allSettled(
      [210000, 190000].map((purchasePrice) =>
        saveAnalysis("demo", { ...original.input, purchasePrice }, original.assumptions, {
          id: original.id,
          expectedVersion: 1,
        }),
      ),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected?.status === "rejected" && rejected.reason).toBeInstanceOf(
      AnalysisConflictError,
    );
    const [first, second] = await Promise.all(
      ["Casa A", "Casa B"].map((name) =>
        saveAnalysis("demo", { ...original.input, name }, original.assumptions),
      ),
    );
    await Promise.all(
      [first, second].map((analysis) =>
        saveAnalysis("demo", { ...analysis.input, purchasePrice: 180000 }, analysis.assumptions, {
          id: analysis.id,
          expectedVersion: 1,
        }),
      ),
    );
    const portfolio = await listAnalyses("demo");
    expect(portfolio).toHaveLength(3);
    for (const id of [first.id, second.id])
      expect(portfolio.find((analysis) => analysis.id === id)).toMatchObject({
        version: 2,
        input: { purchasePrice: 180000 },
      });
  });
});

describe("persistência autenticada", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("usa apenas a API e não mistura os dados locais", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await listAnalyses("cloud")).toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/analyses",
      expect.objectContaining({ credentials: "same-origin", cache: "no-store" }),
    );
  });

  it("não muda para demonstração quando a sessão expira", async () => {
    const replace = vi.fn();
    vi.stubGlobal("window", {
      location: { pathname: "/analises/imovel-a", search: "?edit=1", replace },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Entre na sua conta para continuar." }), {
          status: 401,
        }),
      ),
    );
    await expect(listAnalyses("cloud")).rejects.toThrow("Entre na sua conta");
    expect(replace).toHaveBeenCalledWith(
      "/login?session=expired&next=%2Fanalises%2Fimovel-a%3Fedit%3D1",
    );
  });

  it.each([403, 404, 422, 500])("não trata HTTP %s como sessão expirada", async (status) => {
    const replace = vi.fn();
    vi.stubGlobal("window", { location: { pathname: "/analises", search: "", replace } });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ error: "Falha específica" }), { status })),
    );
    await expect(listAnalyses("cloud")).rejects.toThrow("Falha específica");
    expect(replace).not.toHaveBeenCalled();
  });

  it("redireciona também quando um 401 traz corpo inválido", async () => {
    const replace = vi.fn();
    vi.stubGlobal("window", { location: { pathname: "/comparar", search: "", replace } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("inválido", { status: 401 })));
    await expect(listAnalyses("cloud")).rejects.toThrow("Entre na sua conta");
    expect(replace).toHaveBeenCalledWith("/login?session=expired&next=%2Fcomparar");
  });

  it("retorna null para uma análise não encontrada na conta", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: "Análise não encontrada." }), { status: 404 }),
        ),
    );
    expect(await getAnalysis("cloud", demoAnalysis.id)).toBeNull();
  });

  it("mostra erro de conexão e rejeita payload inválido retornado pelo servidor", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network")));
    await expect(listAnalyses("cloud")).rejects.toThrow("Confira sua conexão");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify([{ id: "x" }]), { status: 200 })),
    );
    await expect(listAnalyses("cloud")).rejects.toThrow();
  });

  it("envia If-Match e converte 409 em AnalysisConflictError", async () => {
    const current = { ...demoAnalysis, version: 2 };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "Esta análise foi alterada em outro local.",
          code: "VERSION_CONFLICT",
          current,
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      saveAnalysis("cloud", demoAnalysis.input, demoAnalysis.assumptions, {
        id: demoAnalysis.id,
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({ current });
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/analyses/${demoAnalysis.id}`,
      expect.objectContaining({ headers: expect.objectContaining({ "If-Match": '"1"' }) }),
    );
  });
});
