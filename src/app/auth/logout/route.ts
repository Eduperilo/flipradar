import { NextResponse } from "next/server";
import { assertSameOrigin, handleApi } from "@/lib/supabase/api";
import { DEMO_COOKIE, isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    if (isSupabaseConfigured()) {
      const client = await createClient();
      await client.auth.signOut({ scope: "local" });
    }
    const response = NextResponse.redirect(new URL("/login", request.url), 303);
    response.cookies.delete(DEMO_COOKIE);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  });
}
