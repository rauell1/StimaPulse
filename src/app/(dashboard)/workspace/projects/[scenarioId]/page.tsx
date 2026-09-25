import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { listRuns } from "@/features/workspace/run-queries";
import { ScenarioActions } from "@/features/workspace/components/scenario-row-actions";
import { RequestRunButton, CancelRunButton, DeleteRunButton } from "@/features/workspace/components/run-controls";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { marketFor, resolveAutomaticDraft } from "@/features/workspace/plan-draft";
import { nextStepFor } from "@/features/workspace/next-step";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { formatMoneyMinor } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Project" };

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
      heading: "Prepare the client proposal",
      body: "The recommendation is ready. You can now generate the client proposal document.",
    },
    "calculation-in-progress": {
      subtitle: "Calculation in progress",
      heading: "Calculation in progress",
      body: "StimaPulse is still calculating this scenario. The result will appear here when the run finishes.",
    },
    "continue-assessment": {
      subtitle: "Assessment in progress",
      heading: "Complete the assessment",
      body: "Confirm the project needs and assumptions so StimaPulse can prepare a recommendation.",
    },
  }[nextStep.kind];
  const market = scenario.draft ? marketFor(scenario.draft.countryCode) : null;
  const resolvedDraft = scenario.draft ? resolveAutomaticDraft(scenario.draft).draft : null;
  const money = (minor: number) => market
    ? formatMoneyMinor(minor, market.currency, market.minorUnitExponent, market.countryCode)
    : String(minor);
  const canDelete = context.organization.role === "owner" || context.organization.role === "admin";

  return (
    <main>
      <Link className="text-link" href="/workspace/projects">Back to projects</Link>
      <header className="ws-header">
        <p className="eyebrow"><span /> {scenario.siteName}</p>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
          <div>
            <h1>{scenario.name}</h1>
            <p className="ws-muted">{nextStepCopy.subtitle} · {nextStepCopy.body}</p>
          </div>
          <div className="scenario-toolbar" style={{ margin: 0 }}>
            {nextStep.kind === "calculation-in-progress" ? (
              <button type="button" className="primary-button" disabled aria-busy="true">
                Calculating…
              </button>
            ) : nextStep.kind === "review-recommendation" ? (
              <Link className="primary-button" href={nextStep.proposal.href}>
                Open client proposal →
              </Link>
            ) : (
              <Link className="primary-button" href={nextStep.href}>
                {nextStep.label} →
              </Link>
            )}
            <Link className="oauth-button" href={`/workspace/projects/${scenario.id}/assessment`}>
              Edit assumptions
            </Link>
            <ScenarioActions scenarioId={scenario.id} canDelete={canDelete} />
          </div>
        </div>
      </header>

      <ProjectJourney scenarioId={scenario.id} projectName={scenario.name} stage="overview" proposalRunId={run?.id} />

      <section className="ws-card" id="recommendation" aria-label="Recommendation">
        <p className="eyebrow">Recommendation</p>
        <h2>{outputs ? "System Sizing & Performance Outcome" : "Recommendation pending"}</h2>
        {!outputs ? (
          <div>
            <p className="ws-muted">Complete and calculate the assessment to see the recommended system sizing, dispatch simulation, and financial savings.</p>
            <div className="scenario-toolbar" style={{ marginTop: "16px" }}>
              <Link className="primary-button" href={`/workspace/projects/${scenario.id}/assessment`}>
                Start technical assessment →
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* System Hardware Configuration */}
            {resolvedDraft && (
              <div style={{ marginBottom: "20px" }}>
                <h3 style={{ fontSize: "14px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", marginBottom: "8px" }}>
                  Hardware Sizing Specifications
                </h3>
                <dl className="client-summary">
                  <div>
                    <dt>Solar PV Capacity</dt>
                    <dd>{resolvedDraft.pvKwp > 0 ? `${resolvedDraft.pvKwp.toFixed(1)} kWp` : "None"}</dd>
                  </div>
                  <div>
                    <dt>Inverter Capacity</dt>
                    <dd>{resolvedDraft.inverterAcKw > 0 ? `${resolvedDraft.inverterAcKw.toFixed(1)} kW AC` : "None"}</dd>
                  </div>
                  <div>
                    <dt>Battery Storage (BESS)</dt>
                    <dd>{resolvedDraft.batteryKwh > 0 ? `${resolvedDraft.batteryKwh.toFixed(1)} kWh` : "None"}</dd>
                  </div>
                  <div>
                    <dt>Target Autonomy</dt>
                    <dd>{resolvedDraft.backupHours > 0 ? `${resolvedDraft.backupHours.toFixed(1)} hours` : "Standard"}</dd>
                  </div>
                </dl>
              </div>
            )}

            {/* Operational Energy Dispatch */}
            <div style={{ marginBottom: "20px" }}>
              <h3 style={{ fontSize: "14px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", marginBottom: "8px" }}>
                Energy Dispatch &amp; Grid Interaction
              </h3>
              <dl className="client-summary">
                <div>
                  <dt>Daily demand served</dt>
                  <dd>{(outputs.dispatch.loadKwhDay + outputs.dispatch.evKwhDay).toFixed(1)} kWh</dd>
                </div>
                <div>
                  <dt>Renewable contribution</dt>
                  <dd>{outputs.dispatch.renewableFrac === null ? "Not available" : `${(outputs.dispatch.renewableFrac * 100).toFixed(0)}%`}</dd>
                </div>
                <div>
                  <dt>Grid energy required</dt>
                  <dd>{outputs.dispatch.gridImportKwhDay.toFixed(1)} kWh/day</dd>
                </div>
                <div>
                  <dt>Unserved demand</dt>
                  <dd>{outputs.dispatch.unservedKwhDay.toFixed(1)} kWh</dd>
                </div>
              </dl>
            </div>

            {/* Financial Returns & Commercial Value */}
            {outputs.financial.baselineCostDayMinor > 0 && (
              <div style={{ marginBottom: "20px" }}>
                <h3 style={{ fontSize: "14px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", marginBottom: "8px" }}>
                  Financial Returns &amp; Commercial Value
                </h3>
                <dl className="client-summary">
                  <div>
                    <dt>Estimated daily saving</dt>
                    <dd>{money(outputs.financial.savingsDayMinor)}</dd>
                  </div>
                  <div>
                    <dt>Estimated annual saving</dt>
                    <dd>{money(outputs.financial.savingsDayMinor * 365)}</dd>
                  </div>
                  <div>
                    <dt>Simple payback</dt>
                    <dd>{outputs.financial.simplePaybackYears === null ? "Not reached" : `${outputs.financial.simplePaybackYears.toFixed(1)} years`}</dd>
                  </div>
                  <div>
                    <dt>Lifetime project saving</dt>
                    <dd>{money(outputs.financial.lifetimeSavingsMinor || outputs.financial.savingsDayMinor * 365 * 25)}</dd>
                  </div>
                </dl>
              </div>
            )}

            {hasRecommendation && (
              <div className="scenario-toolbar" style={{ marginTop: "20px" }}>
                <Link className="primary-button" href={nextStep.proposal.href}>
                  Open client proposal document →
                </Link>
              </div>
            )}

            {outputs.warnings.length > 0 && (
              <details className="advanced-disclosure" style={{ marginTop: "16px" }}>
                <summary>Assumptions and cautions ({outputs.warnings.length})</summary>
                <div className="advanced-content">
                  <ul>{outputs.warnings.map((warning) => <li key={warning.code}>{warning.message}</li>)}</ul>
                </div>
              </details>
            )}
          </>
        )}
      </section>

      <section className="ws-card" aria-label="Calculation History and Engineering Reports">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <p className="eyebrow" style={{ margin: 0 }}>Runs &amp; Reports</p>
            <h2 style={{ margin: "4px 0 0" }}>Calculation History</h2>
          </div>
          <RequestRunButton scenarioId={scenario.id} />
        </div>

        {runs.length === 0 ? (
          <p className="ws-muted">No assessment history yet.</p>
        ) : (
          <ul className="run-history">
            {runs.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.status}</strong>
                  <p className="ws-muted">
                    {item.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC · {item.engineName} v{item.engineVersion}
                  </p>
                </div>
                {item.status === "queued" || item.status === "running" ? <CancelRunButton runId={item.id} /> : null}
                <span className="run-links">
                  {item.status === "succeeded" && item.outputs ? (
                    <>
                      <Link className="ws-badge" href={`/workspace/projects/${scenario.id}/report/${item.id}`}>
                        Engineering report
                      </Link>
                      <a
                        className="ws-badge"
                        href={item.artifactStatus === "succeeded" && item.artifactReportId ? `/api/reports/${item.artifactReportId}/download` : `/api/runs/${item.id}/export`}
                        download
                      >
                        Data export
                      </a>
                    </>
                  ) : null}
                  <DeleteRunButton runId={item.id} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
