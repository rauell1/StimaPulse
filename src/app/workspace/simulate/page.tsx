import { notFound } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario, listScenarios } from "@/features/workspace/scenario-queries";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { safeQuery } from "@/features/workspace/safe-query";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SimulationCockpit } from "@/features/workspace/components/simulation-cockpit";

export const dynamic = "force-dynamic";
export const metadata = { title: "Simulate | SafariCharge V2.1" };

export default async function SimulatePage({ searchParams }: { searchParams: Promise<{ scenario?: string }> }) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null;

  const { scenario: scenarioId } = await searchParams;
  const data = await safeQuery("simulation data", async () => {
    const [scenarioPage, scenario] = await Promise.all([
      listScenarios(organization.id, null, 50),
      scenarioId ? getScenario(organization.id, scenarioId) : null,
    ]);
    return { scenarios: scenarioPage.items, scenario };
  });
  if (!data.ok) return <DegradedNotice />;

  const { scenarios, scenario } = data.data;
  if (scenarioId && !scenario) notFound();
  const initialDraft = scenario?.draft ?? defaultDraft();
  // Load the sizing catalog for the draft's market from the database
  // (falls back to the in-code catalog if unseeded/unreachable).
  const catalog = await loadSizingCatalog(initialDraft.countryCode);
  return (
    <main>
      <SimulationCockpit
        initialDraft={initialDraft}
        scenarioId={scenario?.id}
        scenarioName={scenario?.name}
        siteName={scenario?.siteName}
        scenarios={scenarios.map((item) => ({ id: item.id, name: item.name, siteName: item.siteName }))}
        catalog={catalog}
      />
    </main>
  );
}
