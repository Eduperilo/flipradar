import { AppShell } from "@/components/app-shell";
import { AnalysisProvider } from "@/components/analysis-provider";
import { getDataMode } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const mode = await getDataMode();
  return (
    <AnalysisProvider key={mode} mode={mode}>
      <AppShell mode={mode}>{children}</AppShell>
    </AnalysisProvider>
  );
}
