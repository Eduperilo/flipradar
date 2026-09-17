import { NextResponse } from "next/server";
import { DEMO_COOKIE, isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { authCallbackDestination } from "@/lib/supabase/auth";

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  const destination = authCallbackDestination(new URL(request.url).searchParams.get("next"));
  if (isSupabaseConfigured() && code) {
    const client = await createClient();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(new URL(destination, request.url), 303);
      response.cookies.delete(DEMO_COOKIE);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }
  return NextResponse.redirect(new URL("/login?error=auth", request.url), 303);
}
