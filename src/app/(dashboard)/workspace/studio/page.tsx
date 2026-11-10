import { redirect } from "next/navigation";
import { listApprovedTariffs } from "@/features/decision-platform/queries";
import { StudioWorkbench } from "@/features/studio/components/studio-workbench";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { listScenarios, getScenario } from "@/features/workspace/scenario-queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { can } from "@/lib/authz/policy";
import { getCustomer } from "@/features/customers/queries";
import { studioPrefillFromQuery } from "@/features/studio/prefill";
import { z } from "zod";
import "@/features/studio/studio.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Design studio" };

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{
    customer?: string;
    project?: string;
    scenario?: string;
    template?: string;
    site?: string;
    daily?: string;
    backup?: string;
    essential?: string;
    tariff?: string;
    layout?: string;
    architecture?: string;
    mode?: string;
    new?: string;
    fresh?: string;
  }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const queryParams = await searchParams;
  const { customer: customerParam, template: templateParam, site: siteParam } = queryParams;
  const targetScenarioId = queryParams.project || queryParams.scenario;
  const isNewSession = Boolean(queryParams.new === "1" || queryParams.fresh === "1" || queryParams.mode || (queryParams.architecture && !targetScenarioId));
  const initialArchitecture = (queryParams.architecture as "grid-tied" | "hybrid" | "off-grid") || null;
  const initialMode = queryParams.mode || null;

  const [data, scenarioLookup, customerLookup, sitesLookup] = await Promise.all([
    safeQuery("studio data", () =>
      Promise.all([
        loadSizingCatalog(organization.id, "KE"),
        listScenarios(organization.id, null, 50),
        listApprovedTariffs(organization.id),
      ]),
    ),
    targetScenarioId && z.uuid().safeParse(targetScenarioId).success
      ? safeQuery("studio project lookup", () => getScenario(organization.id, targetScenarioId))
      : Promise.resolve(null),
    customerParam && z.uuid().safeParse(customerParam).success
      ? safeQuery("studio customer", () => getCustomer(organization.id, customerParam))
      : Promise.resolve(null),
    siteParam && z.uuid().safeParse(siteParam).success
      ? safeQuery("studio site lookup", () => listSites(organization.id))
      : Promise.resolve(null),
  ]);

  if (!data.ok) return <DegradedNotice />;

  const [catalog, scenarioPage, approvedTariffs] = data.data;
  const loadedProject = scenarioLookup?.ok && scenarioLookup.data
    ? {
        id: scenarioLookup.data.id,
        siteId: scenarioLookup.data.siteId,
        name: scenarioLookup.data.name,
        siteName: scenarioLookup.data.siteName,
        draft: scenarioLookup.data.draft,
        customer: scenarioLookup.data.customer,
      }
    : null;

  const matchedSite = sitesLookup?.ok && siteParam
    ? sitesLookup.data.find(s => s.id === siteParam)
    : null;

  const initialSite = matchedSite
    ? {
        id: matchedSite.id,
        name: matchedSite.name,
        customer: matchedSite.customerId && matchedSite.customerName
          ? { id: matchedSite.customerId, name: matchedSite.customerName }
          : null,
      }
    : null;

  const customer = customerLookup?.ok && customerLookup.data
    ? { id: customerLookup.data.id, name: customerLookup.data.name }
    : initialSite?.customer ?? loadedProject?.customer ?? null;

  const rate = approvedTariffs.KE?.rateMajor ?? 0;
  const defaultBaseDraft = { ...defaultDraft(), offPeakPriceMajor: rate, peakPriceMajor: rate };
  const initialDraft = loadedProject?.draft ? { ...defaultBaseDraft, ...loadedProject.draft } : defaultBaseDraft;

  const canTender = can(
    {
      authUserId: context.authUserId,
      organizationId: organization.id,
      role: organization.role,
      planTier: organization.planTier,
      planExpiresAt: organization.planExpiresAt,
      permanentEnterpriseAccess: organization.permanentEnterpriseAccess,
    },
    "procurement.manage",
    { organizationId: organization.id },
  );

  return (
    <main className="studio-page">
      <h1 className="sr-only">Design a solar system</h1>
      <StudioWorkbench
        initialDraft={initialDraft}
        catalog={catalog}
        scenarios={scenarioPage.items.map(item => ({ id: item.id, name: item.name, siteName: item.siteName }))}
        canTender={canTender}
        organizationName={organization.name}
        customer={customer}
        loadedProject={loadedProject}
        initialTemplateId={templateParam}
        prefill={studioPrefillFromQuery(queryParams)}
        initialSite={initialSite}
        initialLayout={queryParams.layout === "sheet" ? "sheet" : queryParams.layout === "steps" ? "steps" : undefined}
        isNewSession={isNewSession}
        initialArchitecture={initialArchitecture}
        initialMode={initialMode}
      />
    </main>
  );
}
