import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario, listScenarios } from "@/features/workspace/scenario-queries";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { safeQuery } from "@/features/workspace/safe-query";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SimulationCockpit } from "@/features/workspace/components/simulation-cockpit";
import Link from "next/link";
import { EngineeringEvidence } from "@/features/workspace/components/engineering-evidence";

export const dynamic = "force-dynamic";
export const metadata = { title: "Simulation lab" };

export default async function SimulatePage({ searchParams }: { searchParams: Promise<{ scenario?: string; country?: string }> }) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const { scenario: scenarioId, country } = await searchParams;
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
  // Use the country from the calculator session (passed via ?country=) so the
  // catalog matches the user's selected market, not just the default draft market.
  const catalogCountry = (!scenarioId && country) ? country : initialDraft.countryCode;
  const catalog = await loadSizingCatalog(organization.id, catalogCountry);
  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> Advanced simulation lab</p>
        <h1>Explore technical behavior.</h1>
        <p className="ws-muted">Use this workspace for detailed dispatch exploration. Client-facing recommendations remain in the project.</p>
        {scenario ? <Link className="text-link" href={`/workspace/projects/${scenario.id}`}>Back to project</Link> : null}
      </header>
      <SimulationCockpit
        initialDraft={initialDraft}
        scenarioId={scenario?.id}
        scenarioName={scenario?.name}
        siteName={scenario?.siteName}
        scenarios={scenarios.map((item) => ({ id: item.id, name: item.name, siteName: item.siteName }))}
        catalog={catalog}
      />
      <EngineeringEvidence />
    </main>
  );
}
