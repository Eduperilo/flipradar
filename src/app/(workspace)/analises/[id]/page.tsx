import { AnalysisDetail } from "@/features/analyses/analysis-detail";
export const metadata = { title: "Análise de viabilidade" };
export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AnalysisDetail id={id} />;
}
