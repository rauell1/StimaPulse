import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { listRuns } from "@/features/workspace/run-queries";
import { ScenarioActions } from "@/features/workspace/components/scenario-row-actions";
import { RequestRunButton, CancelRunButton, DeleteRunButton } from "@/features/workspace/components/run-controls";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { marketFor } from "@/features/workspace/plan-draft";
import { nextStepFor } from "@/features/workspace/next-step";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { formatMoneyMinor } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Project | SafariCharge V2.1" };

export default async function ProjectPage({ params }: { params: Promise<{ scenarioId: string }> }) {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const { scenarioId } = await params;
  const detail = await safeQuery("project detail", async () => {
    const [scenario, runs] = await Promise.all([
      getScenario(context.organization!.id, scenarioId),
      listRuns(context.organization!.id, scenarioId),
    ]);
    return { scenario, runs };
  });
  if (!detail.ok) return <DegradedNotice />;
  if (!detail.data.scenario) notFound();

  const scenario = detail.data.scenario;
  const runs = detail.data.runs;
  const run = scenario.latestRun;
  const outputs = run?.outputs ?? null;
  const hasInFlightRun = runs.some(
    (r) =>
      (r.status === "queued" || r.status === "running") &&
      r.authority === "authoritative",
  );
  const nextStep = nextStepFor({
    id: scenario.id,
    latestRun: run ? { id: run.id, hasOutputs: Boolean(run.outputs) } : null,
    hasInFlightRun,
  });
  const hasRecommendation = nextStep.kind === "review-recommendation";
  const nextStepCopy = {
    "review-recommendation": {
      subtitle: "Recommendation ready",
      heading: "Review the recommendation",
      body: "Check the expected savings, renewable contribution and resilience before preparing the client proposal.",
    },
    "calculation-in-progress": {
      subtitle: "Calculation in progress",
      heading: "Calculation in progress",
      body: "SafariCharge is still calculating this scenario. The result will appear here when the run finishes.",
    },
    "continue-assessment": {
      subtitle: "Assessment in progress",
      heading: "Complete the assessment",
      body: "Confirm the project needs and assumptions so SafariCharge can prepare a recommendation.",
    },
  }[nextStep.kind];
  const market = scenario.draft ? marketFor(scenario.draft.countryCode) : null;
  const money = (minor: number) => market
    ? formatMoneyMinor(minor, market.currency, market.minorUnitExponent, market.countryCode)
    : String(minor);
  const canDelete = context.organization.role === "owner" || context.organization.role === "admin";

  return (
    <main>
      <Link className="text-link" href="/workspace/projects">Back to projects</Link>
      <header className="ws-header">
        <p className="eyebrow"><span /> {scenario.siteName}</p>
        <h1>{scenario.name}</h1>
        <p className="ws-muted">{nextStepCopy.subtitle}</p>
      </header>

      <ProjectJourney scenarioId={scenario.id} stage="overview" proposalRunId={run?.id} />

      <section className="ws-card" aria-label="Project next action">
        <p className="eyebrow">Next step</p>
        <h2>{nextStepCopy.heading}</h2>
        <p className="ws-muted">{nextStepCopy.body}</p>
        <div className="scenario-toolbar">
          {nextStep.kind === "calculation-in-progress" ? (
            <button type="button" className="primary-button" disabled aria-busy="true">
              Calculating…
            </button>
          ) : (
            <>
              <Link className="primary-button" href={nextStep.href}>
                {nextStep.label}
              </Link>
              {hasRecommendation && (
                <Link className="oauth-button" href={nextStep.proposal.href}>
                  Open client proposal
                </Link>
              )}
            </>
          )}
        </div>
      </section>

      <section className="ws-card" id="recommendation" aria-label="Recommendation">
        <p className="eyebrow">Recommendation</p>
        <h2>{outputs ? "What this option could deliver" : "Recommendation pending"}</h2>
        {!outputs ? (
          <p className="ws-muted">Complete and calculate the assessment to see the recommended outcome.</p>
        ) : (
          <>
            <dl className="client-summary">
              <div><dt>Daily demand served</dt><dd>{(outputs.dispatch.loadKwhDay + outputs.dispatch.evKwhDay).toFixed(1)} kWh</dd></div>
              <div><dt>Renewable contribution</dt><dd>{outputs.dispatch.renewableFrac === null ? "Not available" : `${(outputs.dispatch.renewableFrac * 100).toFixed(0)}%`}</dd></div>
              <div><dt>Grid energy required</dt><dd>{outputs.dispatch.gridImportKwhDay.toFixed(1)} kWh</dd></div>
              <div><dt>Unserved demand</dt><dd>{outputs.dispatch.unservedKwhDay.toFixed(1)} kWh</dd></div>
              {outputs.financial.baselineCostDayMinor > 0 && (
                <>
                  <div><dt>Estimated daily saving</dt><dd>{money(outputs.financial.savingsDayMinor)}</dd></div>
                  <div><dt>Simple payback</dt><dd>{outputs.financial.simplePaybackYears === null ? "Not reached" : `${outputs.financial.simplePaybackYears.toFixed(1)} years`}</dd></div>
                </>
              )}
            </dl>
            {outputs.warnings.length > 0 && (
              <details className="advanced-disclosure">
                <summary>Assumptions and cautions ({outputs.warnings.length})</summary>
                <div className="advanced-content"><ul>{outputs.warnings.map((warning) => <li key={warning.code}>{warning.message}</li>)}</ul></div>
              </details>
            )}
          </>
        )}
      </section>

      <section className="ws-card" id="proposal" aria-label="Proposal">
        <p className="eyebrow">Proposal</p>
        <h2>Turn the recommendation into a client conversation.</h2>
        <p className="ws-muted">The proposal explains the recommended system, commercial value, assumptions and delivery steps in plain language.</p>
        {hasRecommendation ? (
          <Link className="primary-button" href={nextStep.proposal.href}>View proposal</Link>
        ) : (
          <p className="ws-muted">A proposal becomes available after the first completed assessment.</p>
        )}
      </section>

      <section className="ws-card" aria-label="Delivery">
        <p className="eyebrow">Delivery</p>
        <h2>Move from recommendation to implementation.</h2>
        <p className="ws-muted">Explore finance, suppliers, fleet assets and performance monitoring when the client is ready.</p>
        <Link className="primary-button" href={`/workspace/decisions?scenario=${scenario.id}`}>Open delivery workspace</Link>
      </section>

      <section className="ws-card" aria-label="Simulation Lab">
        <p className="eyebrow">Simulation Lab</p>
        <h2>Test engineering assumptions and explore alternative designs.</h2>
        <p className="ws-muted">Interactively tune solar, battery and load parameters to see how the system performs across a full representative year.</p>
        <Link className="primary-button" href={`/workspace/simulate?scenario=${scenario.id}`}>Open simulation lab</Link>
      </section>

      <details className="advanced-disclosure">
        <summary>Advanced: versions, engineering reports and data</summary>
        <div className="advanced-content">
          <div className="scenario-toolbar">
            <Link className="oauth-button" href={`/workspace/projects/${scenario.id}/assessment`}>Edit technical assumptions</Link>
            <ScenarioActions scenarioId={scenario.id} canDelete={canDelete} />
          </div>
          <RequestRunButton scenarioId={scenario.id} />
          {runs.length === 0 ? <p className="ws-muted">No assessment history yet.</p> : (
            <ul className="run-history">
              {runs.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.status}</strong>
                    <p className="ws-muted">{item.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC · {item.engineName} v{item.engineVersion}</p>
                  </div>
                  {item.status === "queued" || item.status === "running" ? <CancelRunButton runId={item.id} /> : null}
                  <span className="run-links">
                    {item.status === "succeeded" && item.outputs ? (
                      <>
                        <Link className="ws-badge" href={`/workspace/projects/${scenario.id}/report/${item.id}`}>Engineering report</Link>
                        <a className="ws-badge" href={item.artifactStatus === "succeeded" && item.artifactReportId ? `/api/reports/${item.artifactReportId}/download` : `/api/runs/${item.id}/export`} download>Data export</a>
                      </>
                    ) : null}
                    <DeleteRunButton runId={item.id} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </main>
  );
}
