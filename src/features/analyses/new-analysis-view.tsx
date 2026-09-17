"use client";
import { useRouter } from "next/navigation";
import { useAnalyses } from "@/components/analysis-provider";
import { PageHeading } from "@/components/ui";
import { AnalysisForm } from "@/features/analyses/analysis-form";
import { saveAnalysis } from "@/lib/repository";
export function NewAnalysisView() {
  const router = useRouter();
  const { mode, refresh } = useAnalyses();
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
          const saved = await saveAnalysis(mode, input, assumptions);
          await refresh();
          router.push(`/analises/${saved.id}`);
        }}
      />
    </>
  );
}
