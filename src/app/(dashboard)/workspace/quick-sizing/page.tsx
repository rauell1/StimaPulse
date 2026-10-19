import { redirect } from "next/navigation";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { listApprovedTariffs } from "@/features/decision-platform/queries";
import { QuickSizing } from "@/features/workspace/components/quick-sizing";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { hasEnergySystems } from "@/features/workspace/systems";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { estimateInputs, questionsFromQuery } from "@/features/workspace/quick-sizing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quick sizing" };

export default async function QuickSizingPage({ searchParams }: { searchParams: Promise<{ kw?: string; backup?: string; tariff?: string }> }) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const data = await safeQuery("quick sizing", () =>
    Promise.all([listSites(organization.id), listApprovedTariffs(organization.id), loadSizingCatalog(organization.id, "KE")]),
  );
  if (!data.ok) return <DegradedNotice />;
  const [sites, approvedTariffs, catalog] = data.data;
  const tariff = approvedTariffs.KE?.rateMajor ?? 0;
  const questions = questionsFromQuery(await searchParams);
  let initialInputs;
  try {
    initialInputs = questions ? estimateInputs(catalog, { ...questions, tariffMajor: questions.tariffMajor || tariff }) : undefined;
  } catch {
    initialInputs = undefined;
  }
  const projects = sites.filter(site => hasEnergySystems(site) && site.countryCode === "KE").map(site => ({ id: site.id, name: site.name }));

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> Quick sizing</p>
        <h1>Solar hybrid sizing and quotation</h1>
        <p className="ws-muted">
          Enter a size or a load and choose the equipment. The system, engineering checks, bill of materials and payback update as you type, using your catalog prices.
        </p>
      </header>
      <QuickSizing catalog={catalog} baseDraft={defaultDraft()} defaultTariffMajor={tariff} initialInputs={initialInputs} projects={projects} />
    </main>
  );
}
