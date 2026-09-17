import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { DEMO_COOKIE, getSupabaseConfig, isSupabaseConfigured } from "./config";
import type { Database } from "./database.types";

export async function createClient() {
  const { url, key } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot write cookies. The proxy refreshes them.
        }
      },
    },
  });
}

export async function getDataMode(): Promise<"demo" | "cloud"> {
  if (!isSupabaseConfigured()) return "demo";
  const cookieStore = await cookies();
  return cookieStore.get(DEMO_COOKIE)?.value === "1" ? "demo" : "cloud";
}
