import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ProjectAssessmentPage({
  params,
}: {
  params: Promise<{ scenarioId: string }>;
}) {
  const { scenarioId } = await params;
  redirect(`/workspace/studio?scenario=${encodeURIComponent(scenarioId)}`);
}
