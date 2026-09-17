import { LoginForm } from "@/features/auth/login-form";
import { hasAuthError } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
export const dynamic = "force-dynamic";
export const metadata = { title: "Entrar" };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; error_code?: string }>;
}) {
  const params = await searchParams;
  return <LoginForm configured={isSupabaseConfigured()} authError={hasAuthError(params)} />;
}
