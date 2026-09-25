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
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { eq, desc } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Project assessment | StimaPulse" };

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
        
        {orgAssets.length > 0 && (
          <div style={{ marginTop: "32px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", marginBottom: "16px" }}>
              Organization Vault Files
            </h3>
            <ul style={{ display: "flex", flexDirection: "column", gap: "12px", listStyle: "none", padding: 0, margin: 0 }}>
              {orgAssets.map((asset) => (
                <li key={asset.id} style={{ display: "flex", alignItems: "center", gap: "12px", background: "var(--soft)", padding: "16px", borderRadius: "8px" }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontWeight: 500, fontSize: "14px" }}>{asset.fileName}</p>
                    <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--muted)" }}>
                      {(asset.byteSize / 1024 / 1024).toFixed(2)} MB &middot; Status: {asset.scanStatus}
                    </p>
                  </div>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                    {asset.createdAt.toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}
