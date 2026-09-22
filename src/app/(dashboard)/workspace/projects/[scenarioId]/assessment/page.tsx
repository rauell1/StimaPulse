import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { PlanStepper } from "@/features/workspace/components/plan-stepper";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import {
  enabledSystemIds,
  hasEnergySystems,
  isEnergySystem,
  systemById,
} from "@/features/workspace/systems";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { SecureUploadZone } from "@/features/uploads/components/secure-upload-zone";

export const dynamic = "force-dynamic";
export const metadata = { title: "Project assessment | SafariCharge" };

export default async function ProjectAssessmentPage({
  params,
}: {
  params: Promise<{ scenarioId: string }>;
}) {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const { scenarioId } = await params;
  const result = await safeQuery("project assessment", async () => {
    const [scenario, sites] = await Promise.all([
      getScenario(context.organization!.id, scenarioId),
      listSites(context.organization!.id),
    ]);
    const catalog = await loadSizingCatalog(context.organization!.id, scenario?.draft?.countryCode);
    return { scenario, sites, catalog };
  });
  if (!result.ok) return <DegradedNotice />;
  if (!result.data.scenario) notFound();
  const scenario = result.data.scenario;
  const energySites = result.data.sites.filter(hasEnergySystems);
  const catalog = result.data.catalog;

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
      <ProjectJourney scenarioId={scenario.id} projectName={scenario.name} stage="assessment" proposalRunId={scenario.latestRun?.id} />
      <PlanStepper
        sites={energySites.map((site) => ({
          id: site.id,
          name: site.name,
          systems: enabledSystemIds(site)
            .filter(isEnergySystem)
            .map((id) => systemById(id).shortLabel),
        }))}
        scenarioId={scenario.id}
        scenarioName={scenario.name}
        initialDraft={scenario.draft}
        catalog={catalog}
      />
      <section style={{ marginTop: "48px" }}>
        <h2>Supporting Documents</h2>
        <p className="ws-muted" style={{ marginBottom: "24px", maxWidth: "600px" }}>
          Upload RFQ documents, utility bills, fleet schedules, or any other files relevant to this project. Files are strictly isolated to your organization and scanned for malware before being accessible.
        </p>
        <SecureUploadZone />
      </section>
    </main>
  );
}
