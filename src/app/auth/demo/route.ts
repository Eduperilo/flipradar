import { NextResponse } from "next/server";
import { DEMO_COOKIE } from "@/lib/supabase/config";

export async function GET(request: Request) {
  const response = NextResponse.redirect(new URL("/dashboard", request.url), 303);
  response.cookies.set(DEMO_COOKIE, "1", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
