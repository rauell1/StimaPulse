import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * "Try an idea" is the Design studio: changes there are not saved until the
 * planner chooses to save. A project link opens that project's design.
 */
export default async function SimulatePage({ searchParams }: { searchParams: Promise<{ scenario?: string }> }) {
  const { scenario } = await searchParams;
  redirect(scenario ? `/workspace/studio?scenario=${encodeURIComponent(scenario)}` : "/workspace/studio");
}
