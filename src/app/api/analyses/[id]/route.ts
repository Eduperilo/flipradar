import {
  ApiError,
  assertSameOrigin,
  authenticatedClient,
  handleApi,
  jsonResponse,
  parsePayload,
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
    const payload = await parsePayload(request);
    const { error } = await client.rpc("save_analysis", {
      p_id: id,
      p_input: payload.input as Json,
      p_assumptions: payload.assumptions as Json,
    });
    if (error?.code === "P0002") throw new ApiError("Análise não encontrada.", 404);
    if (error) throw new ApiError("Não foi possível atualizar a análise. Tente novamente.", 500);
    const [analysis] = await readAnalyses(client, user.id, id);
    if (!analysis) throw new ApiError("Análise não encontrada.", 404);
    return jsonResponse(analysis);
  });
}

export async function DELETE(request: Request, context: Context) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const id = validateId((await context.params).id);
    const { client, user } = await authenticatedClient();
    const { data, error } = await client
      .from("analyses")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();
    if (error) throw new ApiError("Não foi possível excluir a análise. Tente novamente.", 500);
    if (!data) throw new ApiError("Análise não encontrada.", 404);
    return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  });
}
