import { z } from "zod";
import { analysisInputSchema, assumptionsSchema } from "@/features/analyses/schema";
import { demoAnalysis } from "@/lib/demo-data";
import { sessionExpiredLoginUrl } from "@/lib/safe-navigation";
import { withDemoLock } from "@/lib/demo-lock";
import type { Analysis } from "@/types/analysis";

export type DataMode = "demo" | "cloud";
export const DEMO_STORAGE_KEY = "flipradar:analyses:v1";

const analysisSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().positive().default(1),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  isDemo: z.boolean(),
  input: analysisInputSchema,
  assumptions: assumptionsSchema,
});
const storageSchema = z.object({ version: z.literal(1), analyses: z.array(analysisSchema) });

class RepositoryError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class AnalysisConflictError extends Error {
  constructor(
    message: string,
    readonly current: Analysis,
  ) {
    super(message);
    this.name = "AnalysisConflictError";
  }
}

export type AnalysisTarget = { id: string; expectedVersion: number };

function getStorage(): Storage {
  if (typeof window === "undefined")
    throw new Error("As análises de demonstração são acessadas no navegador.");
  try {
    return window.localStorage;
  } catch {
    throw new Error(
      "Seu navegador bloqueou o armazenamento local. Habilite-o para usar a demonstração.",
    );
  }
}

function persistDemo(analyses: Analysis[]): void {
  try {
    getStorage().setItem(DEMO_STORAGE_KEY, JSON.stringify({ version: 1, analyses }));
  } catch {
    throw new Error(
      "Não foi possível salvar neste navegador. Verifique o espaço e as permissões de armazenamento.",
    );
  }
}

function readDemo(): Analysis[] {
  let raw: string | null;
  try {
    raw = getStorage().getItem(DEMO_STORAGE_KEY);
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error("Não foi possível acessar as análises neste navegador.");
  }
  if (raw === null) {
    const initial = [analysisSchema.parse({ ...demoAnalysis, isDemo: true })];
    return initial;
  }
  try {
    return storageSchema
      .parse(JSON.parse(raw))
      .analyses.map((analysis) => ({ ...analysis, isDemo: true }));
  } catch {
    throw new Error(
      "Os dados locais não puderam ser lidos. Eles foram preservados; restaure a demonstração para começar novamente.",
    );
  }
}

async function apiRequest(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api/analyses${path}`, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new Error("Não foi possível conectar. Confira sua conexão e tente novamente.");
  }
  if (response.status === 204) return null;
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    if (response.status === 401) {
      redirectExpiredSession();
      throw new RepositoryError("Entre na sua conta para continuar.", 401);
    }
    throw new Error("O servidor retornou uma resposta inválida. Tente novamente.");
  }
  if (!response.ok) {
    const error = z.object({ error: z.string() }).safeParse(result);
    if (response.status === 401) redirectExpiredSession();
    if (response.status === 409) {
      const conflict = z
        .object({
          error: z.string(),
          code: z.literal("VERSION_CONFLICT"),
          current: analysisSchema,
        })
        .safeParse(result);
      if (conflict.success)
        throw new AnalysisConflictError(conflict.data.error, conflict.data.current);
    }
    throw new RepositoryError(
      error.success ? error.data.error : "Não foi possível concluir a solicitação.",
      response.status,
    );
  }
  return result;
}

function redirectExpiredSession(): void {
  if (typeof window === "undefined") return;
  window.location.replace(
    sessionExpiredLoginUrl(`${window.location.pathname}${window.location.search}`),
  );
}

export async function listAnalyses(mode: DataMode): Promise<Analysis[]> {
  if (mode === "demo" && typeof navigator !== "undefined" && navigator.locks) {
    await withDemoLock(() => {
      if (getStorage().getItem(DEMO_STORAGE_KEY) === null) persistDemo(readDemo());
    });
  }
  const analyses =
    mode === "demo" ? readDemo() : z.array(analysisSchema).parse(await apiRequest(""));
  return analyses.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getAnalysis(mode: DataMode, id: string): Promise<Analysis | null> {
  if (mode === "demo") return readDemo().find((analysis) => analysis.id === id) ?? null;
  try {
    return analysisSchema.parse(await apiRequest(`/${encodeURIComponent(id)}`));
  } catch (error) {
    if (error instanceof RepositoryError && error.status === 404) return null;
    throw error;
  }
}

export async function saveAnalysis(
  mode: DataMode,
  input: Analysis["input"],
  assumptions: Analysis["assumptions"],
  target?: AnalysisTarget,
): Promise<Analysis> {
  const parsedInput = analysisInputSchema.parse(input);
  const parsedAssumptions = assumptionsSchema.parse(assumptions);
  if (mode === "cloud") {
    return analysisSchema.parse(
      await apiRequest(target ? `/${encodeURIComponent(target.id)}` : "", {
        method: target ? "PUT" : "POST",
        headers: target ? { "If-Match": `"${target.expectedVersion}"` } : undefined,
        body: JSON.stringify({ input: parsedInput, assumptions: parsedAssumptions }),
      }),
    );
  }
  return withDemoLock(() => {
    const analyses = readDemo();
    const previous = target ? analyses.find((analysis) => analysis.id === target.id) : undefined;
    if (target && !previous) throw new Error("Análise não encontrada. Atualize a página.");
    if (target && previous && previous.version !== target.expectedVersion)
      throw new AnalysisConflictError("Esta análise foi alterada em outro local.", previous);
    const now = new Date().toISOString();
    const analysis: Analysis = {
      id: target?.id ?? crypto.randomUUID(),
      version: previous ? previous.version + 1 : 1,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      isDemo: true,
      input: parsedInput,
      assumptions: parsedAssumptions,
    };
    persistDemo([analysis, ...analyses.filter((item) => item.id !== analysis.id)]);
    return analysis;
  });
}

export async function deleteAnalysis(mode: DataMode, target: AnalysisTarget): Promise<void> {
  if (mode === "cloud") {
    await apiRequest(`/${encodeURIComponent(target.id)}`, {
      method: "DELETE",
      headers: { "If-Match": `"${target.expectedVersion}"` },
    });
    return;
  }
  return withDemoLock(() => {
    const analyses = readDemo();
    const current = analyses.find((analysis) => analysis.id === target.id);
    if (!current) throw new Error("Análise não encontrada.");
    if (current.version !== target.expectedVersion)
      throw new AnalysisConflictError("Esta análise foi alterada em outro local.", current);
    persistDemo(analyses.filter((analysis) => analysis.id !== target.id));
  });
}

/** Call only after the user explicitly chooses to reset their local demonstration. */
export async function resetDemoData(): Promise<Analysis[]> {
  return withDemoLock(() => {
    const analyses = [analysisSchema.parse({ ...demoAnalysis, isDemo: true })];
    persistDemo(analyses);
    return analyses;
  });
}
