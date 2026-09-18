import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { analysisInputSchema, assumptionsSchema } from "@/features/analyses/schema";
import type { Analysis } from "@/types/analysis";
import { canonicalizeLocalOrigin } from "./auth";
import { createClient } from "./server";
import { isSupabaseConfigured } from "./config";
import type { Database } from "./database.types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export const analysisPayloadSchema = z
  .object({
    input: analysisInputSchema,
    assumptions: assumptionsSchema,
  })
  .strict();

export function parseIfMatch(request: Request): number {
  const value = request.headers.get("if-match");
  if (value === null) throw new ApiError("Informe a versão atual da análise.", 428);
  const match = /^"([1-9]\d*)"$/.exec(value);
  if (!match) throw new ApiError("A versão informada é inválida.", 400);
  const version = Number(match[1]);
  if (!Number.isSafeInteger(version) || version > 2_147_483_647)
    throw new ApiError("A versão informada é inválida.", 400);
  return version;
}

export function validateId(id: string): string {
  const result = z.uuid().safeParse(id);
  if (!result.success) throw new ApiError("Análise não encontrada.", 404);
  return result.data;
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && canonicalizeLocalOrigin(origin) !== canonicalizeLocalOrigin(request.url)) {
    throw new ApiError("Origem da solicitação não autorizada.", 403);
  }
}

export async function authenticatedClient() {
  if (!isSupabaseConfigured()) {
    throw new ApiError("O acesso à conta requer a configuração do Supabase.", 503);
  }
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new ApiError("Entre na sua conta para continuar.", 401);
  return { client, user: data.user };
}

export async function parsePayload(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    throw new ApiError("Envie os dados no formato JSON.", 415);
  }
  // Bound bytes while streaming; Content-Length is not a trustworthy limit.
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError("Informe os dados da análise.", 400);
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > 32_768) {
      await reader.cancel();
      throw new ApiError("A análise excede o tamanho permitido.", 413);
    }
    body += decoder.decode(chunk.value, { stream: true });
  }
  body += decoder.decode();
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new ApiError("Não foi possível interpretar os dados enviados.", 400);
  }
  const result = analysisPayloadSchema.safeParse(json);
  if (!result.success) {
    throw new ApiError(result.error.issues[0]?.message ?? "Confira os campos informados.", 422);
  }
  return result.data;
}

export async function readAnalyses(
  client: SupabaseClient<Database>,
  userId: string,
  id?: string,
): Promise<Analysis[]> {
  void userId; // Ownership is enforced by auth.uid() and RLS inside the RPC.
  const { data: rows, error } = await client.rpc("read_analyses_v2", { p_id: id ?? null });
  if (error) throw new ApiError("Não foi possível carregar suas análises. Tente novamente.", 500);
  if (!rows?.length) return [];

  return rows.map(analysisFromSnapshot);
}

export function analysisFromSnapshot(value: unknown): Analysis {
  const parsed = z
    .object({
      id: z.uuid(),
      version: z.number().int().positive(),
      created_at: z.iso.datetime({ offset: true }),
      updated_at: z.iso.datetime({ offset: true }),
      input: analysisInputSchema,
      assumptions: assumptionsSchema,
    })
    .safeParse(value);
  if (!parsed.success) throw new ApiError("O servidor retornou uma análise inválida.", 500);
  const row = parsed.data;
  return {
    id: row.id,
    version: row.version,
    input: row.input,
    assumptions: row.assumptions,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isDemo: false,
  };
}

export function jsonResponse(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function handleApi(action: () => Promise<Response>): Promise<Response> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof ApiError) return jsonResponse({ error: error.message }, error.status);
    return jsonResponse(
      { error: "Não foi possível concluir a solicitação. Tente novamente." },
      500,
    );
  }
}
