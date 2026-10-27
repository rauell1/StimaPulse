import { redirect } from "next/navigation";
import { listApprovedTariffs } from "@/features/decision-platform/queries";
import { StudioWorkbench } from "@/features/studio/components/studio-workbench";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { listScenarios } from "@/features/workspace/scenario-queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { can } from "@/lib/authz/policy";
import "@/features/studio/studio.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Simulation Studio" };

export default async function StudioPage() {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  // The Studio prices against the Kenyan cost book; other markets keep the assessment flow.
  const data = await safeQuery("studio data", () => Promise.all([
    loadSizingCatalog(organization.id, "KE"),
    listScenarios(organization.id, null, 50),
    listApprovedTariffs(organization.id),
  ]));
  if (!data.ok) return <DegradedNotice />;
  const [catalog, scenarioPage, approvedTariffs] = data.data;
  const rate = approvedTariffs.KE?.rateMajor ?? 0;
  const initialDraft = { ...defaultDraft(), offPeakPriceMajor: rate, peakPriceMajor: rate };
  const canTender = can({ authUserId: context.authUserId, organizationId: organization.id, role: organization.role, planTier: organization.planTier, planExpiresAt: organization.planExpiresAt, permanentEnterpriseAccess: organization.permanentEnterpriseAccess }, "procurement.manage", { organizationId: organization.id });

  return (
    <main className="studio-page">
      <header className="ws-header">
        <p className="eyebrow">Simulation Studio</p>
        <h1>Design, simulate and tender a solar system</h1>
        <p>Outline the site on the map, shape the demand, run the 8,760-hour dispatch, then export the single-line diagram and send the bill of materials to suppliers.</p>
      </header>
      <StudioWorkbench
        initialDraft={initialDraft}
        catalog={catalog}
        scenarios={scenarioPage.items.map(item => ({ id: item.id, name: item.name, siteName: item.siteName }))}
        canTender={canTender}
      />
    </main>
  );
}
