import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { PlanStepper } from "@/features/workspace/components/plan-stepper";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";

export const dynamic = "force-dynamic";
export const metadata = { title: "Project assessment | SafariCharge" };

export default async function ProjectAssessmentPage({
  params,
}: {
  params: Promise<{ scenarioId: string }>;
}) {
  const context = await getWorkspaceContext();
  if (!context?.organization) return null;
  const { scenarioId } = await params;
  const result = await safeQuery("project assessment", async () => {
    const [scenario, sites] = await Promise.all([
      getScenario(context.organization!.id, scenarioId),
      listSites(context.organization!.id),
    ]);
    return { scenario, sites };
  });
  if (!result.ok) return <DegradedNotice />;
  if (!result.data.scenario) notFound();
  const scenario = result.data.scenario;
  const energySites = result.data.sites.filter(
    (site) => site.gridEnabled || site.solarEnabled || site.evChargingEnabled,
  );

  return (
    <main>
      <Link className="text-link" href={`/workspace/projects/${scenario.id}`}>
        Back to project
      </Link>
      <header className="ws-header">
        <p className="eyebrow"><span /> {scenario.siteName}</p>
        <h1>Complete the assessment.</h1>
        <p className="ws-muted">
          Answer the guided questions to update {scenario.name}. Engineering
          assumptions remain available inside the relevant steps.
        </p>
      </header>
      <ProjectJourney scenarioId={scenario.id} stage="assessment" proposalRunId={scenario.latestRun?.id} />
      <PlanStepper
        sites={energySites.map((site) => ({
          id: site.id,
          name: site.name,
          systems: [
            site.solarEnabled ? "Solar" : null,
            site.evChargingEnabled ? "EV" : null,
            site.gridEnabled ? "Grid" : null,
          ].filter((system): system is string => Boolean(system)),
        }))}
        scenarioId={scenario.id}
        scenarioName={scenario.name}
        initialDraft={scenario.draft}
      />
    </main>
  );
}
