import {
  ApiError,
  analysisFromSnapshot,
  assertSameOrigin,
  authenticatedClient,
  handleApi,
  jsonResponse,
  parsePayload,
  parseIfMatch,
  readAnalyses,
  validateId,
} from "@/lib/supabase/api";
import type { Json } from "@/lib/supabase/database.types";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  return handleApi(async () => {
    const id = validateId((await context.params).id);
    const { client, user } = await authenticatedClient();
    const [analysis] = await readAnalyses(client, user.id, id);
    if (!analysis) throw new ApiError("Análise não encontrada.", 404);
    return jsonResponse(analysis);
  });
}

export async function PUT(request: Request, context: Context) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const id = validateId((await context.params).id);
    const { client, user } = await authenticatedClient();
    const expectedVersion = parseIfMatch(request);
    const payload = await parsePayload(request);
    const { data: snapshot, error } = await client.rpc("save_analysis_v2", {
      p_id: id,
      p_expected_version: expectedVersion,
      p_input: payload.input as Json,
      p_assumptions: payload.assumptions as Json,
    });
    if (error?.code === "P0002") throw new ApiError("Análise não encontrada.", 404);
    if (error?.code === "40001") {
      const [current] = await readAnalyses(client, user.id, id);
      if (!current) throw new ApiError("Análise não encontrada.", 404);
      return jsonResponse(
        {
          error: "Esta análise foi alterada em outro local.",
          code: "VERSION_CONFLICT",
          current,
        },
        409,
      );
    }
    if (error) throw new ApiError("Não foi possível atualizar a análise. Tente novamente.", 500);
    return jsonResponse(analysisFromSnapshot(snapshot));
  });
}

export async function DELETE(request: Request, context: Context) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const id = validateId((await context.params).id);
    const { client, user } = await authenticatedClient();
    const expectedVersion = parseIfMatch(request);
    const { data, error } = await client.rpc("delete_analysis_v2", {
      p_id: id,
      p_expected_version: expectedVersion,
    });
    if (error?.code === "40001") {
      const [current] = await readAnalyses(client, user.id, id);
      if (!current) throw new ApiError("Análise não encontrada.", 404);
      return jsonResponse(
        {
          error: "Esta análise foi alterada em outro local.",
          code: "VERSION_CONFLICT",
          current,
        },
        409,
      );
    }
    if (error?.code === "P0002") throw new ApiError("Análise não encontrada.", 404);
    if (error) throw new ApiError("Não foi possível excluir a análise. Tente novamente.", 500);
    if (!data) throw new ApiError("Análise não encontrada.", 404);
    return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  });
}
