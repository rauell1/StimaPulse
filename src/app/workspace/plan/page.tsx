import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { PlanStepper } from "@/features/workspace/components/plan-stepper";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";

export const dynamic = "force-dynamic";

export const metadata = { title: "Plan | SafariCharge V2" };

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null;

  const params = await searchParams;
  const planData = await safeQuery("plan data", async () => {
    const siteList = await listSites(organization.id);
    // ?scenario= loads an existing scenario's latest draft for a new
    // version. getScenario is org-scoped: a foreign id → fresh plan.
    const scenario = params.scenario
      ? await getScenario(organization.id, params.scenario)
      : null;
    return { siteList, scenario };
  });
  if (!planData.ok) return <DegradedNotice />;
  const { siteList, scenario } = planData.data;

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Plan
        </p>
        <h1>
          {scenario
            ? `Revising “${scenario.name}”`
            : "One guided journey to a defensible decision."}
        </h1>
        {scenario && (
          <p className="ws-muted">
            Editing assumption version {scenario.assumptionVersion} of this
            scenario - saving writes version{" "}
            {(scenario.assumptionVersion ?? 0) + 1}.
          </p>
        )}
      </header>
      <PlanStepper
        sites={siteList.map((s) => ({ id: s.id, name: s.name }))}
        scenarioId={scenario?.id}
        scenarioName={scenario?.name}
        initialDraft={scenario?.draft ?? null}
      />
    </main>
  );
}
