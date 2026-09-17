import { NextResponse } from "next/server";
import { assertSameOrigin, authenticatedClient, handleApi } from "@/lib/supabase/api";
import { DEMO_COOKIE } from "@/lib/supabase/config";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    await authenticatedClient();
    const response = NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
    response.cookies.delete(DEMO_COOKIE);
    return response;
  });
}
