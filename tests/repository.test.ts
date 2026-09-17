import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoAnalysis } from "@/lib/demo-data";
import {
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
      created.id,
    );
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.input.purchasePrice).toBe(200_000);
    await deleteAnalysis("demo", created.id);
    await deleteAnalysis("demo", demoAnalysis.id);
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
      saveAnalysis("demo", demoAnalysis.input, demoAnalysis.assumptions, "inexistente"),
    ).rejects.toThrow("não encontrada");
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(previous);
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
});
