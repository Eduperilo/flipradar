import { NextResponse } from "next/server";
import { DEMO_COOKIE, isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const parameters = new URL(request.url).searchParams;
  const tokenHash = parameters.get("token_hash");
  const type = parameters.get("type");
  if (isSupabaseConfigured() && tokenHash && (type === "email" || type === "signup")) {
    const client = await createClient();
    const { error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) {
      const response = NextResponse.redirect(new URL("/dashboard", request.url), 303);
      response.cookies.delete(DEMO_COOKIE);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }
  return NextResponse.redirect(new URL("/login?error=auth", request.url), 303);
}
