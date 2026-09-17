import { ResetPasswordForm } from "@/features/auth/password-recovery";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Redefinir senha" };
export default function ResetPasswordPage() {
  return <ResetPasswordForm configured={isSupabaseConfigured()} />;
}
