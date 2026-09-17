import {
  ApiError,
  assertSameOrigin,
  authenticatedClient,
  handleApi,
  jsonResponse,
  parsePayload,
  readAnalyses,
} from "@/lib/supabase/api";
import type { Json } from "@/lib/supabase/database.types";

export async function GET() {
  return handleApi(async () => {
    const { client, user } = await authenticatedClient();
    return jsonResponse(await readAnalyses(client, user.id));
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const { client, user } = await authenticatedClient();
    const payload = await parsePayload(request);
    const { data: id, error } = await client.rpc("save_analysis", {
      p_id: null,
      p_input: payload.input as Json,
      p_assumptions: payload.assumptions as Json,
    });
    if (error || !id)
      throw new ApiError("Não foi possível salvar a análise. Tente novamente.", 500);
    const [analysis] = await readAnalyses(client, user.id, id);
    if (!analysis)
      throw new ApiError(
        "A análise foi salva, mas não pôde ser carregada. Atualize a página.",
        500,
      );
    return jsonResponse(analysis, 201);
  });
}
