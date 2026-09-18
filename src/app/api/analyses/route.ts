import {
  ApiError,
  analysisFromSnapshot,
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
    const { client } = await authenticatedClient();
    const payload = await parsePayload(request);
    const { data: snapshot, error } = await client.rpc("save_analysis_v2", {
      p_id: null,
      p_expected_version: null,
      p_input: payload.input as Json,
      p_assumptions: payload.assumptions as Json,
    });
    if (error || !snapshot)
      throw new ApiError("Não foi possível salvar a análise. Tente novamente.", 500);
    return jsonResponse(analysisFromSnapshot(snapshot), 201);
  });
}
