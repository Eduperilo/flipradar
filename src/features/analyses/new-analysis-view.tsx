"use client";
import { useRouter } from "next/navigation";
import { useAnalyses } from "@/components/analysis-provider";
import { PageHeading } from "@/components/ui";
import { AnalysisForm } from "@/features/analyses/analysis-form";
import { applyConfirmedMutation } from "@/lib/analysis-state";
import { saveAnalysis } from "@/lib/repository";
export function NewAnalysisView() {
  const router = useRouter();
  const { mode, reconcile, upsertAnalysis } = useAnalyses();
  return (
    <>
      <PageHeading
        eyebrow="UMA NOVA OPORTUNIDADE"
        title="Vamos colocar na ponta do lápis."
        description="Preencha os dados do imóvel. Os cálculos acompanham você em tempo real."
      />
      <AnalysisForm
        onCancel={() => router.push("/analises")}
        onSave={async (input, assumptions) => {
          const saved = await applyConfirmedMutation(
            () => saveAnalysis(mode, input, assumptions),
            upsertAnalysis,
            reconcile,
          );
          router.push(`/analises/${saved.id}`);
        }}
      />
    </>
  );
}
