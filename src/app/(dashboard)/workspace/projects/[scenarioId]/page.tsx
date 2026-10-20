import { z } from "zod";
import { effectivePlan } from "@/lib/billing/plans";
import { tariffEvidencePreset } from "@/features/workspace/tariff-evidence-preset";
import { ResultProgress } from "@/features/workspace/components/result-progress";
import { ResultSummary } from "@/features/workspace/components/result-summary";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { listRuns, getRunRecord } from "@/features/workspace/run-queries";
import { ScenarioActions } from "@/features/workspace/components/scenario-row-actions";
import { RequestRunButton, CancelRunButton, DeleteRunButton } from "@/features/workspace/components/run-controls";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { draftWithSavedEquipment, resolveWorkspaceEquipment } from "@/features/workspace/equipment-context";
import { marketFor } from "@/features/workspace/plan-draft";
import { nextStepFor } from "@/features/workspace/next-step";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { formatMoneyMinor } from "@/lib/format";
import { LocalTime } from "@/components/local-time";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";
import { expireStalledRuns } from "@/lib/jobs/run-recovery";
import { scheduleAuthoritativeRunRecovery } from "@/features/workspace/run-kickoff";

const RUN_STATUS_LABELS: Record<string, string> = {
  queued: "Waiting to start",
  running: "Calculating",
  succeeded: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

/** Plain description of who made a run, instead of the engine name. */
function runKindLabel(authority: string) {
  return authority === "authoritative" ? "Final calculation" : "Quick estimate";
}

type HistoryRun = Awaited<ReturnType<typeof listRuns>>[number];

function RunHistoryList({ runs, scenarioId }: { runs: HistoryRun[]; scenarioId: string }) {
  return (
    <ul className="run-history">
      {runs.map((item) => (
        <li key={item.id}>
          <div>
            <strong>{runKindLabel(item.authority)} · {RUN_STATUS_LABELS[item.status] ?? item.status}</strong>
            <p className="ws-muted">
              <LocalTime date={item.createdAt} />
            </p>
            {item.status === "failed" && <p role="status">{item.failureMessage ?? "The calculation could not finish. Please try again."}</p>}
          </div>
          {item.status === "queued" || item.status === "running" ? <CancelRunButton runId={item.id} /> : null}
          <span className="run-links">
            {item.status === "succeeded" && item.outputs ? (
              <>
                <Link className="ws-badge" href={`/workspace/projects/${scenarioId}/report/${item.id}`}>
                  View report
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
  );
}

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
export const metadata = { title: "Project" };

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ scenarioId: string }>; searchParams: Promise<{ run?: string; calculating?: string }> }) {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const { scenarioId } = await params;
  const queryParams = await searchParams;
  const followRunId = queryParams.calculating === "1" && z.uuid().safeParse(queryParams.run).success ? queryParams.run : null;
  const detail = await safeQuery("project detail", async () => {
    await expireStalledRuns(context.organization!.id, scenarioId);
    const [scenario, runs, followed] = await Promise.all([
      getScenario(context.organization!.id, scenarioId),
      listRuns(context.organization!.id, scenarioId),
      followRunId ? getRunRecord(context.organization!.id, followRunId) : Promise.resolve(null),
    ]);
    return { scenario, runs, followed };
  });
  if (!detail.ok) return <DegradedNotice />;
  if (!detail.data.scenario) notFound();

  const scenario = detail.data.scenario;
  const runs = detail.data.runs;
  const followed = detail.data.followed?.scenarioId === scenarioId && detail.data.followed.authority === "authoritative" ? detail.data.followed : null;
  const run = followed?.status === "succeeded" && followed.outputs ? followed : scenario.latestRun;
  const outputs = run?.outputs ?? null;
  // The summary needs the run's saved inputs (upfront cost, currency); fall back to the detail groups if unavailable.
  const resultRecord = run && outputs
    ? followed?.id === run.id
      ? followed
      : await safeQuery("project result inputs", () => getRunRecord(context.organization!.id, run.id)).then((result) => (result.ok ? result.data : null))
    : null;
  const hasInFlightRun = runs.some(
    (r) =>
      (r.status === "queued" || r.status === "running") &&
      r.authority === "authoritative",
  );
  // Refreshing the organization-scoped project can resume interrupted delivery.
  // Only the newest active run is considered, and its atomic lease prevents
  // overlapping refreshes or a queued callback from doing duplicate work.
  const pendingRun = followed && ["queued", "running"].includes(followed.status) ? followed : runs.find(r => r.authority === "authoritative" && (r.status === "queued" || r.status === "running"));
  if (pendingRun) scheduleAuthoritativeRunRecovery(pendingRun.id);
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
      body: "Open the proposal to share it, then ask suppliers to quote.",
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
  const equipment = scenario.draft && !followed ? await safeQuery("project equipment", () => resolveWorkspaceEquipment(scenario.draft!, context.organization!.id)) : null;
  if (equipment && !equipment.ok) return <DegradedNotice />;
  const resolvedDraft = followed && scenario.draft ? draftWithSavedEquipment(scenario.draft, followed.inputs) : equipment?.ok ? equipment.data : null;
  const tariffCatalog = await loadKplcCatalog();
  const tariffPreset = resolvedDraft ? tariffEvidencePreset(resolvedDraft, tariffCatalog.profiles) : null;
  const money = (minor: number) => market
    ? formatMoneyMinor(minor, market.currency, market.minorUnitExponent, market.countryCode)
    : String(minor);
  const canDelete = context.organization.role === "owner" || context.organization.role === "admin";
  // Final calculations first; browser previews are never the first thing opened.
  const finalRuns = runs.filter((item) => item.authority === "authoritative");
  const quickEstimates = runs.filter((item) => item.authority !== "authoritative");

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> {scenario.siteName && scenario.siteName.trim().toLowerCase() !== scenario.name.trim().toLowerCase() ? scenario.siteName : "Project option"}</p>
        <div className="project-header-row">
          <div>
            <h1>{scenario.name}</h1>
            <p className="ws-muted">{nextStepCopy.subtitle} · {nextStepCopy.body}</p>
          </div>
          <div className="scenario-toolbar project-header-actions">
            {nextStep.kind === "calculation-in-progress" ? (
              <button type="button" className="primary-button" disabled aria-busy="true">
                Calculating…
              </button>
            ) : nextStep.kind === "review-recommendation" ? (
              <Link className="primary-button" href={nextStep.proposal.href}>
                Open proposal →
              </Link>
            ) : (
              <Link className="primary-button" href={nextStep.href}>
                {nextStep.label} →
              </Link>
            )}
            {nextStep.kind !== "continue-assessment" && (
              <Link className="secondary-button" href={`/workspace/projects/${scenario.id}/assessment`}>
                Edit inputs
              </Link>
            )}
            <ScenarioActions scenarioId={scenario.id} canDelete={canDelete} />
          </div>
        </div>
      </header>

      <ResultProgress active={followed ? ["queued", "running"].includes(followed.status) : hasInFlightRun} resultHref={followed?.status === "succeeded" && followed.outputs ? `/workspace/projects/${scenario.id}/report/${followed.id}` : undefined} />
      {followed && ["failed", "cancelled"].includes(followed.status) && <p role="alert">{followed.status === "failed" ? "This calculation could not finish. Your inputs are saved. Review them and calculate again." : "Calculation stopped. Your inputs remain saved."} <Link href={`/workspace/projects/${scenario.id}/assessment`}>Review and retry</Link></p>}
      <ProjectJourney
        scenarioId={scenario.id}
        projectName={scenario.name}
        siteName={scenario.siteName}
        customer={scenario.customer}
        stage="overview"
        proposalRunId={outputs && run?.authority === "authoritative" ? run.id : null}
      />

      <section className="ws-card" id="recommendation" aria-label="Recommendation">
        <p className="eyebrow">Recommendation</p>
        <h2>{outputs ? "Your recommended system" : nextStep.kind === "calculation-in-progress" ? "Calculating your results" : "Your results are not ready yet"}</h2>
        {!outputs && nextStep.kind === "calculation-in-progress" ? (
          <p className="ws-muted">This usually takes about two minutes. Your report opens automatically when it is ready, and you can leave this page while you wait.</p>
        ) : !outputs ? (
          <div>
            <p className="ws-muted">Complete your assessment to see an equipment recommendation and estimated savings.</p>
            <div className="scenario-toolbar project-section-actions">
              <Link className="primary-button" href={`/workspace/projects/${scenario.id}/assessment`}>
                Continue assessment →
              </Link>
            </div>
          </div>
        ) : (
          <>
            {resultRecord?.inputs && <ResultSummary inputs={resultRecord.inputs} outputs={outputs} showExplanation={false} showHeading={false} />}

            {/* System Hardware Configuration */}
            {resolvedDraft && (
              <div className="recommendation-group">
                <h3 className="recommendation-group-title">
                  Recommended equipment
                </h3>
                <dl className="client-summary">
                  <div>
                    <dt>Solar panels</dt>
                    <dd>{resolvedDraft.pvKwp > 0 ? `${resolvedDraft.pvKwp.toFixed(1)} kWp` : "None"}</dd>
                  </div>
                  <div>
                    <dt>Inverter</dt>
                    <dd>{resolvedDraft.inverterAcKw > 0 ? `${resolvedDraft.inverterAcKw.toFixed(1)} kW AC` : "None"}</dd>
                  </div>
                  <div>
                    <dt>Battery storage</dt>
                    <dd>{resolvedDraft.batteryKwh > 0 ? `${resolvedDraft.batteryKwh.toFixed(1)} kWh` : "None"}</dd>
                  </div>
                  <div>
                    <dt>Backup time</dt>
                    <dd>{resolvedDraft.backupHours > 0 ? `${resolvedDraft.backupHours.toFixed(1)} hours` : "Standard"}</dd>
                  </div>
                </dl>
              </div>
            )}

            <details className="advanced-disclosure project-section-actions" open={!resultRecord?.inputs}>
            <summary>View energy and savings details</summary>
            {/* Operational Energy Dispatch */}
            <div className="recommendation-group">
              <h3 className="recommendation-group-title">
                Daily energy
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
              <div className="recommendation-group">
                <h3 className="recommendation-group-title">
                  Savings over time (estimate)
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
            </details>

            {hasRecommendation && (
              <div className="scenario-toolbar project-section-actions">
                <Link className="secondary-button" href={`/workspace/decisions?section=procurement&scenario=${scenario.id}`}>
                  Request supplier quotes{effectivePlan(context.organization) === "free" ? <span className="pro-badge">Pro</span> : " →"}
                </Link>
              </div>
            )}

            {outputs.warnings.length > 0 && (
              <details className="advanced-disclosure project-section-actions">
                <summary>Assumptions and cautions ({outputs.warnings.length})</summary>
                <div className="advanced-content">
                  <ul>{outputs.warnings.map((warning) => <li key={warning.code}>{warning.message}</li>)}</ul>
                </div>
              </details>
            )}
          </>
        )}
      </section>

      <section className="ws-card" aria-label="Calculations and reports">
        <div className="run-history-heading">
          <div>
            <p className="eyebrow">Calculations and reports</p>
            <h2>Calculation history</h2>
          </div>
        </div>

        {runs.length === 0 ? (
          <p className="ws-muted">No calculations yet.</p>
        ) : (
          <>
            {finalRuns.length > 0 ? (
              <RunHistoryList runs={finalRuns} scenarioId={scenario.id} />
            ) : (
              <p className="ws-muted">No final calculations yet.</p>
            )}
            {quickEstimates.length > 0 && (
              <details className="advanced-disclosure run-history-estimates">
                <summary>Show quick estimates ({quickEstimates.length})</summary>
                <p className="ws-muted">Quick estimates are made in your browser while you edit. They are not the final calculation.</p>
                <RunHistoryList runs={quickEstimates} scenarioId={scenario.id} />
              </details>
            )}
          </>
        )}

        <details className="calculate-again">
          <summary className="secondary-button">{finalRuns.length > 0 ? "Calculate again" : "Calculate my system"}</summary>
          <p className="ws-muted">Confirm the electricity price, then start a new final calculation. Your current results stay in the history.</p>
          <RequestRunButton scenarioId={scenario.id} tariffPreset={tariffPreset} />
        </details>
      </section>
    </main>
  );
}
