import { LoginForm } from "@/features/auth/login-form";
import { hasAuthError } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { safeWorkspaceDestination } from "@/lib/safe-navigation";
export const dynamic = "force-dynamic";
export const metadata = { title: "Entrar" };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; error_code?: string; next?: string; session?: string }>;
}) {
  const params = await searchParams;
  return (
    <LoginForm
      configured={isSupabaseConfigured()}
      authError={hasAuthError(params)}
      sessionExpired={params.session === "expired"}
      returnTo={safeWorkspaceDestination(params.next)}
    />
  );
}
