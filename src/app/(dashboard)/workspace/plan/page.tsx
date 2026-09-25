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
      </section>
    </main>
  );
}
