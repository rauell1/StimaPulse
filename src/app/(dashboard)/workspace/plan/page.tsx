import Link from "next/link";
import { permanentRedirect, redirect } from "next/navigation";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { listApprovedTariffs } from "@/features/decision-platform/queries";
import { PlanStepper } from "@/features/workspace/components/plan-stepper";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import {
  enabledSystemIds,
  hasEnergySystems,
  isEnergySystem,
  systemById,
} from "@/features/workspace/systems";
import { solarProviderCapabilities } from "@/lib/solar/google-solar";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { SecureUploadZone } from "@/features/uploads/components/secure-upload-zone";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { eq, desc } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const metadata = { title: "New assessment" };

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const params = await searchParams;
  if (params.scenario) {
    permanentRedirect(`/workspace/projects/${params.scenario}/assessment`);
  }

  const planData = await safeQuery("assessment plan", () =>
    Promise.all([listSites(organization.id), listApprovedTariffs(organization.id), loadSizingCatalog(organization.id)]),
  );
  if (!planData.ok) return <DegradedNotice />;
  const [allSites, approvedTariffs, catalog] = planData.data;
  const energySites = allSites.filter(hasEnergySystems);

  const orgAssets = await db().select().from(uploadedAssets)
    .where(eq(uploadedAssets.organizationId, context.organization!.id))
    .orderBy(desc(uploadedAssets.createdAt))
    .limit(10);

  if (energySites.length === 0) {
    return (
      <main>
        <header className="ws-header">
          <p className="eyebrow"><span /> New assessment</p>
          <h1>Add a project first.</h1>
        </header>
        <section className="ws-card system-gate-card">
          <h2>Enable solar, grid or EV charging to start an assessment.</h2>
          <p className="ws-muted">
            Add a project with at least one energy system. StimaPulse will
            then guide you through the information needed for a recommendation.
          </p>
          <Link href="/workspace/projects" className="primary-button">
            Go to projects
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> New assessment</p>
        <h1>Tell us about the project.</h1>
        <p className="ws-muted">
          Follow the guided questions. You can refine technical assumptions later.
        </p>
      </header>
      <PlanStepper
        sites={energySites.map((site) => ({
          id: site.id,
          name: site.name,
          systems: enabledSystemIds(site)
            .filter(isEnergySystem)
            .map((id) => systemById(id).shortLabel),
        }))}
        initialDraft={null}
        approvedTariffs={approvedTariffs}
        googleAvailable={solarProviderCapabilities().googleAvailable}
        eeaRestricted={solarProviderCapabilities().eeaRestricted}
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
