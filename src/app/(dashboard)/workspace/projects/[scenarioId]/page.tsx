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
import { WorkflowStagesGuide } from "@/features/workspace/components/workflow-stages-guide";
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

function RunHistoryList({ runs, scenarioId, activeAssumptionSetId, money }: { runs: HistoryRun[]; scenarioId: string; activeAssumptionSetId: string | null; money: (minor: number) => string }) {
  return (
    <ul className="run-history">
      {runs.map((item) => {
        const financial = item.status === "succeeded" ? item.outputs?.financial : undefined;
        const earlier = item.authority === "authoritative" && activeAssumptionSetId !== null && item.assumptionSetId !== activeAssumptionSetId;
        return (
          <li key={item.id}>
            <div>
              <strong>{runKindLabel(item.authority)} · {RUN_STATUS_LABELS[item.status] ?? item.status}</strong>
              {earlier && <span className="project-tag">Earlier version of the design</span>}
              <p className="ws-muted">
                <LocalTime date={item.createdAt} />
              </p>
              {/* The figures that usually differ between runs, so two reports can be told apart. */}
              {financial && financial.baselineCostDayMinor > 0 && (
                <p className="ws-muted run-history-figures">
                  Power cost before solar {money(financial.baselineCostDayMinor)}/day · saves {money(financial.savingsDayMinor * 365)}/year · {financial.simplePaybackYears === null ? "payback not reached" : `pays back in ${financial.simplePaybackYears.toFixed(1)} years`}
                </p>
              )}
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
        );
      })}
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
  // Before a final calculation exists, show the newest quick estimate (for
  // example the one saved from the Design studio), clearly labelled.
  const latestEstimate = !outputs ? runs.find((item) => item.authority !== "authoritative" && item.status === "succeeded" && item.outputs) : undefined;
  const estimateRecord = latestEstimate
    ? await safeQuery("project estimate inputs", () => getRunRecord(context.organization!.id, latestEstimate.id)).then((result) => (result.ok ? result.data : null))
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
  // Failed and stopped runs are kept for the record but folded away.
  const unfinishedFinalRuns = finalRuns.filter((item) => item.status === "failed" || item.status === "cancelled");
  const listedFinalRuns = finalRuns.filter((item) => item.status !== "failed" && item.status !== "cancelled");
  // The newest final result made before the design was last edited, if the
  // current design has none of its own.
  const earlierFinal = !outputs
    ? finalRuns.find((item) => item.status === "succeeded" && item.outputs && item.assumptionSetId !== scenario.assumptionSetId)
    : undefined;
  const quickEstimates = runs.filter((item) => item.authority !== "authoritative");

  const shown = outputs && resultRecord?.inputs
    ? { inputs: resultRecord.inputs, outputs, final: true }
    : estimateRecord?.inputs && estimateRecord.outputs
      ? { inputs: estimateRecord.inputs, outputs: estimateRecord.outputs, final: false }
      : null;
  const canCalculate = Boolean(scenario.draft);
  const inFlight = nextStep.kind === "calculation-in-progress" || (followed ? ["queued", "running"].includes(followed.status) : false);
  const quotesHref = `/workspace/decisions?section=procurement&scenario=${scenario.id}`;
  const statusLine = hasRecommendation
    ? "Final results are ready. Share the proposal, then ask suppliers to quote."
    : inFlight
      ? "Calculating the final results. This usually takes about two minutes."
      : canCalculate
        ? "The design is saved. Confirm the electricity price to calculate the final results."
        : "Finish the assessment so StimaPulse can recommend a system.";

  return (
    <main className="project-page">
      <ProjectJourney
        scenarioId={scenario.id}
        projectName={scenario.name}
        siteName={scenario.siteName}
        customer={scenario.customer}
        stage="overview"
        proposalRunId={outputs && run?.authority === "authoritative" ? run.id : null}
      />

      <header className="project-head">
        <div>
          <p className="eyebrow">{scenario.siteName && scenario.siteName.trim().toLowerCase() !== scenario.name.trim().toLowerCase() ? scenario.siteName : "Project option"}</p>
          <h1>{scenario.name}</h1>
          <p className="ws-muted">{statusLine}</p>
        </div>
        <div className="scenario-toolbar project-header-actions">
          <Link className="secondary-button" href={`/workspace/studio?scenario=${scenario.id}`}>
            Open in Studio
          </Link>
          <Link className="secondary-button" href={`/workspace/projects/${scenario.id}/assessment`}>
            Edit inputs
          </Link>
          <ScenarioActions scenarioId={scenario.id} canDelete={canDelete} />
        </div>
      </header>

      {/* One next step, with its one action, always first. */}
      <section className="project-next" id="calculate" aria-labelledby="project-next-title" data-state={hasRecommendation ? "ready" : inFlight ? "working" : "todo"}>
        <p className="eyebrow">What to do next</p>
        {hasRecommendation && nextStep.kind === "review-recommendation" ? (
          <>
            <h2 id="project-next-title">Share the proposal</h2>
            <p className="ws-muted">{nextStepCopy.body}</p>
            <div className="scenario-toolbar">
              <Link className="primary-button" href={nextStep.proposal.href}>Open proposal →</Link>
              <Link className="secondary-button" href={quotesHref}>
                Request supplier quotes{effectivePlan(context.organization) === "free" ? <span className="pro-badge">Pro</span> : null}
              </Link>
              {run && <Link className="text-link" href={`/workspace/projects/${scenario.id}/report/${run.id}`}>View the full report</Link>}
            </div>
          </>
        ) : inFlight ? (
          <>
            <h2 id="project-next-title">Calculating your results</h2>
            <p className="ws-muted">Your report opens automatically when it is ready, and you can leave this page while you wait.</p>
          </>
        ) : canCalculate ? (
          <>
            <h2 id="project-next-title">Calculate the final results</h2>
            <p className="ws-muted">We simulate a full year with the confirmed electricity price. It uses one calculation from your plan and takes about two minutes.</p>
            <RequestRunButton scenarioId={scenario.id} tariffPreset={tariffPreset} />
          </>
        ) : (
          <>
            <h2 id="project-next-title">{nextStepCopy.heading}</h2>
            <p className="ws-muted">{nextStepCopy.body}</p>
            <div className="scenario-toolbar">
              <Link className="primary-button" href={`/workspace/projects/${scenario.id}/assessment`}>Continue assessment →</Link>
            </div>
          </>
        )}
        <ResultProgress active={followed ? ["queued", "running"].includes(followed.status) : hasInFlightRun} resultHref={followed?.status === "succeeded" && followed.outputs ? `/workspace/projects/${scenario.id}/report/${followed.id}` : undefined} />
        {followed && ["failed", "cancelled"].includes(followed.status) && <p role="alert">{followed.status === "failed" ? "This calculation could not finish. Your inputs are saved. Review them and calculate again." : "Calculation stopped. Your inputs remain saved."} <Link href={`/workspace/projects/${scenario.id}/assessment`}>Review and retry</Link></p>}
      </section>

      <details className="project-details project-workflow-disclosure">
        <summary>How Design Studio, Full Assessment, Proposal, and Supplier Quotes fit together</summary>
        <div className="project-details-body">
          <WorkflowStagesGuide
            scenarioId={scenario.id}
            hasDraft={Boolean(scenario.draft)}
            hasAuthoritativeRun={Boolean(outputs && run?.authority === "authoritative")}
            hasEstimate={Boolean(latestEstimate)}
            inFlight={inFlight}
            proposalHref={hasRecommendation && nextStep.kind === "review-recommendation" ? nextStep.proposal.href : null}
            canCalculate={canCalculate}
          />
        </div>
      </details>

      <section className="project-panel" id="recommendation" aria-labelledby="project-glance-title">
        <div className="project-panel-head">
          <h2 id="project-glance-title">{shown?.final ? "Your recommended system" : "The design at a glance"}</h2>
          {shown && !shown.final && <span className="project-tag">Estimate, not final</span>}
        </div>
        {earlierFinal && (
          <p className="project-earlier-note" role="note">
            The design was changed after its last final calculation (<LocalTime date={earlierFinal.createdAt} />), so these figures are an estimate for the changed design.{" "}
            <Link href={`/workspace/projects/${scenario.id}/report/${earlierFinal.id}`}>See the earlier final result</Link>, or calculate again to update it.
          </p>
        )}
        {shown ? <ResultSummary inputs={shown.inputs} outputs={shown.outputs} showExplanation={false} showHeading={false} /> : (
          <p className="ws-muted">The cost, savings and payback appear here once the design has been calculated.</p>
        )}

        {resolvedDraft && (
          <dl className="client-summary project-equipment" aria-label="Equipment">
            <div><dt>Solar panels</dt><dd>{resolvedDraft.pvKwp > 0 ? `${resolvedDraft.pvKwp.toFixed(1)} kWp` : "None"}</dd></div>
            <div><dt>Inverter</dt><dd>{resolvedDraft.inverterAcKw > 0 ? `${resolvedDraft.inverterAcKw.toFixed(1)} kW AC` : "None"}</dd></div>
            <div><dt>Battery storage</dt><dd>{resolvedDraft.batteryKwh > 0 ? `${resolvedDraft.batteryKwh.toFixed(1)} kWh` : "None"}</dd></div>
            <div><dt>Backup time</dt><dd>{resolvedDraft.backupHours > 0 ? `${resolvedDraft.backupHours.toFixed(1)} hours` : "Standard"}</dd></div>
          </dl>
        )}

        {shown && (
          <details className="advanced-disclosure project-section-actions">
            <summary>Energy and savings details</summary>
            <div className="recommendation-group">
              <h3 className="recommendation-group-title">Daily energy</h3>
              <dl className="client-summary">
                <div><dt>Daily demand served</dt><dd>{(shown.outputs.dispatch.loadKwhDay + shown.outputs.dispatch.evKwhDay).toFixed(1)} kWh</dd></div>
                <div><dt>Renewable contribution</dt><dd>{shown.outputs.dispatch.renewableFrac === null ? "Not available" : `${(shown.outputs.dispatch.renewableFrac * 100).toFixed(0)}%`}</dd></div>
                <div><dt>Grid energy required</dt><dd>{shown.outputs.dispatch.gridImportKwhDay.toFixed(1)} kWh/day</dd></div>
                <div><dt>Unserved demand</dt><dd>{shown.outputs.dispatch.unservedKwhDay.toFixed(1)} kWh</dd></div>
              </dl>
            </div>
            {shown.outputs.financial.baselineCostDayMinor > 0 && (
              <div className="recommendation-group">
                <h3 className="recommendation-group-title">Savings over time (estimate)</h3>
                <dl className="client-summary">
                  <div><dt>Estimated daily saving</dt><dd>{money(shown.outputs.financial.savingsDayMinor)}</dd></div>
                  <div><dt>Estimated annual saving</dt><dd>{money(shown.outputs.financial.savingsDayMinor * 365)}</dd></div>
                  <div><dt>Simple payback</dt><dd>{shown.outputs.financial.simplePaybackYears === null ? "Not reached" : `${shown.outputs.financial.simplePaybackYears.toFixed(1)} years`}</dd></div>
                  <div><dt>Lifetime project saving</dt><dd>{money(shown.outputs.financial.lifetimeSavingsMinor || shown.outputs.financial.savingsDayMinor * 365 * shown.inputs.financial.analysisYears)}</dd></div>
                </dl>
              </div>
            )}
          </details>
        )}

        {shown && shown.outputs.warnings.length > 0 && (
          <details className="advanced-disclosure project-section-actions">
            <summary>Assumptions and cautions ({shown.outputs.warnings.length})</summary>
            <div className="advanced-content">
              <ul>{shown.outputs.warnings.map((warning) => <li key={warning.code}>{warning.message}</li>)}</ul>
            </div>
          </details>
        )}
      </section>

      <details className="project-panel project-history" open={followed?.status === "failed" || undefined}>
        <summary>
          <span>Calculations and reports</span>
          <small>{listedFinalRuns.length === 1 ? "1 final calculation" : `${listedFinalRuns.length} final calculations`}</small>
        </summary>
        {runs.length === 0 ? (
          <p className="ws-muted">No calculations yet.</p>
        ) : (
          <>
            {listedFinalRuns.length > 0 ? (
              <RunHistoryList runs={listedFinalRuns} scenarioId={scenario.id} activeAssumptionSetId={scenario.assumptionSetId} money={money} />
            ) : (
              <p className="ws-muted">No final calculations yet.</p>
            )}
            {unfinishedFinalRuns.length > 0 && (
              <details className="advanced-disclosure run-history-estimates" open={followed?.status === "failed" || undefined}>
                <summary>Show calculations that did not finish ({unfinishedFinalRuns.length})</summary>
                <RunHistoryList runs={unfinishedFinalRuns} scenarioId={scenario.id} activeAssumptionSetId={scenario.assumptionSetId} money={money} />
              </details>
            )}
            {quickEstimates.length > 0 && (
              <details className="advanced-disclosure run-history-estimates">
                <summary>Show quick estimates ({quickEstimates.length})</summary>
                <p className="ws-muted">Quick estimates are made in your browser while you design. They are not the final calculation.</p>
                <RunHistoryList runs={quickEstimates} scenarioId={scenario.id} activeAssumptionSetId={scenario.assumptionSetId} money={money} />
              </details>
            )}
          </>
        )}
        {hasRecommendation && (
          <details className="calculate-again">
            <summary className="secondary-button">Calculate again</summary>
            <p className="ws-muted">Confirm the electricity price, then start a new final calculation. Your current results stay in the history.</p>
            <RequestRunButton scenarioId={scenario.id} tariffPreset={tariffPreset} />
          </details>
        )}
      </details>
    </main>
  );
}
