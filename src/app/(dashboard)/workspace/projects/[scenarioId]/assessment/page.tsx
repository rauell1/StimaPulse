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
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { eq, desc } from "drizzle-orm";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Project assessment" };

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
    const [catalog, tariffCatalog] = await Promise.all([loadSizingCatalog(context.organization!.id, scenario?.draft?.countryCode), loadKplcCatalog()]);
    return { scenario, sites, catalog, tariffCatalog };
  });
  if (!result.ok) return <DegradedNotice />;
  if (!result.data.scenario) notFound();
  const scenario = result.data.scenario;
  const energySites = result.data.sites.filter(hasEnergySystems);
  const catalog = result.data.catalog;

  const orgAssets = await db().select().from(uploadedAssets)
    .where(eq(uploadedAssets.organizationId, context.organization!.id))
    .orderBy(desc(uploadedAssets.createdAt))
    .limit(10);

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
          assumptions remain available inside the relevant steps. Your work saves
          automatically as you go.
        </p>
      </header>
      <ProjectJourney scenarioId={scenario.id} projectName={scenario.name} siteName={scenario.siteName} stage="assessment" proposalRunId={scenario.latestRun?.id} />
      <PlanStepper
        key={`${context.authUserId}:${context.organization.id}:${scenario.id}`}
        initialSiteId={scenario.siteId}
        sites={energySites.map((site) => ({
          id: site.id,
          name: site.name,
          countryCode: site.countryCode,
          systems: enabledSystemIds(site)
            .filter(isEnergySystem)
            .map((id) => systemById(id).shortLabel),
        }))}
        scenarioId={scenario.id}
        scenarioName={scenario.name}
        initialDraft={scenario.draft}
        catalog={catalog}
        regionalTariffs={result.data.tariffCatalog.profiles}
        tariffUpdatedAt={result.data.tariffCatalog.updatedAt}
        surchargesEffectiveFrom={result.data.tariffCatalog.surchargesEffectiveFrom}
        tariffSourceUnavailable={result.data.tariffCatalog.source === "unavailable"}
        orgAssets={orgAssets}
      />
    </main>
  );
}
