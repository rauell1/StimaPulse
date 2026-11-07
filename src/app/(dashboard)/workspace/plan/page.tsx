import { permanentRedirect, redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Full assessment" };

/**
 * A new design starts in the Design studio. The full assessment is the
 * optional "Details" stage of a saved project, reached from that project.
 */
export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string; site?: string }>;
}) {
  const params = await searchParams;
  if (params.scenario) permanentRedirect(`/workspace/projects/${encodeURIComponent(params.scenario)}/assessment`);
  redirect(params.site ? `/workspace/studio?site=${encodeURIComponent(params.site)}` : "/workspace/studio");
}
