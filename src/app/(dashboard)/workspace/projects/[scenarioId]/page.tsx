import { ResultProgress } from "@/features/workspace/components/result-progress";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { listRuns } from "@/features/workspace/run-queries";
import { ScenarioActions } from "@/features/workspace/components/scenario-row-actions";
import { RequestRunButton, CancelRunButton, DeleteRunButton } from "@/features/workspace/components/run-controls";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { resolveWorkspaceEquipment } from "@/features/workspace/equipment-context";
import { marketFor } from "@/features/workspace/plan-draft";
import { nextStepFor } from "@/features/workspace/next-step";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { formatMoneyMinor } from "@/lib/format";
import { LocalTime } from "@/components/local-time";
import { computeAllInRate } from "@/domain/tariffs";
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

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
export const metadata = { title: "Project" };

export default async function ProjectPage({ params }: { params: Promise<{ scenarioId: string }> }) {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const { scenarioId } = await params;
  const detail = await safeQuery("project detail", async () => {
    await expireStalledRuns(context.organization!.id, scenarioId);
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
  // Refreshing the organization-scoped project can resume interrupted delivery.
  // Only the newest active run is considered, and its atomic lease prevents
  // overlapping refreshes or a queued callback from doing duplicate work.
  const pendingRun = runs.find(r => r.authority === "authoritative" && (r.status === "queued" || r.status === "running"));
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
  const equipment = scenario.draft ? await safeQuery("project equipment", () => resolveWorkspaceEquipment(scenario.draft!, context.organization!.id)) : null;
  if (equipment && !equipment.ok) return <DegradedNotice />;
  const resolvedDraft = equipment?.ok ? equipment.data : null;
  const tariffCatalog = await loadKplcCatalog();
  const tariffProfile = resolvedDraft ? tariffCatalog.profiles.filter(profile => profile.countryCode === resolvedDraft.countryCode).find((profile) => {
    const offPeak = profile.structure.energyWindows[0]?.pricePerKwhMinor ?? 0;
    const peakWindow = profile.structure.energyWindows.find((window) => window.startHour >= 6 && window.startHour < 22);
    const peak = peakWindow?.pricePerKwhMinor ?? 0;
    const demand = profile.structure.demandChargeMinorPerKwMonth / 100 || null;
    const baseRatesMatch = Math.abs(resolvedDraft.offPeakPriceMajor - offPeak / 100) < 0.01
      && Math.abs(resolvedDraft.peakPriceMajor - peak / 100) < 0.01;
    const billedRatesMatch = Math.abs(resolvedDraft.offPeakPriceMajor - computeAllInRate(offPeak, profile.structure.surcharges) / 100) < 0.01
      && Math.abs(resolvedDraft.peakPriceMajor - (peak > 0 ? computeAllInRate(peak, profile.structure.surcharges) / 100 : 0)) < 0.01;
    return (baseRatesMatch || billedRatesMatch) && (resolvedDraft.demandChargePerKwMajor ?? null) === demand;
  }) : undefined;
  const tariffPreset = tariffProfile ? (() => {
    const peakWindow = tariffProfile.structure.energyWindows.find((window) => window.startHour >= 6 && window.startHour < 22);
    const demand = tariffProfile.structure.demandChargeMinorPerKwMonth;
    const rateText = peakWindow
      ? `Day ${market?.currency} ${resolvedDraft!.peakPriceMajor.toFixed(2)}/kWh · Night ${market?.currency} ${resolvedDraft!.offPeakPriceMajor.toFixed(2)}/kWh`
      : `${market?.currency} ${resolvedDraft!.offPeakPriceMajor.toFixed(2)}/kWh`;
    return {
      label: tariffProfile.customerClass,
      priceSummary: demand > 0 ? `${rateText} · Demand ${market?.currency} ${(demand / 100).toLocaleString()}/kVA` : rateText,
      sourceUrl: tariffProfile.sourceUrl,
      reviewedAt: tariffProfile.lastReviewed,
      effectiveFrom: tariffProfile.effectiveFrom,
      effectiveTo: tariffProfile.effectiveTo,
    };
  })() : null;
  const money = (minor: number) => market
    ? formatMoneyMinor(minor, market.currency, market.minorUnitExponent, market.countryCode)
    : String(minor);
  const canDelete = context.organization.role === "owner" || context.organization.role === "admin";

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> {scenario.siteName}</p>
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
                Open client proposal →
              </Link>
            ) : (
              <Link className="primary-button" href={nextStep.href}>
                {nextStep.label} →
              </Link>
            )}
            {nextStep.kind !== "continue-assessment" && (
              <Link className="secondary-button" href={`/workspace/projects/${scenario.id}/assessment`}>
                Edit site inputs
              </Link>
            )}
            <ScenarioActions scenarioId={scenario.id} canDelete={canDelete} />
          </div>
        </div>
      </header>

      <ResultProgress active={hasInFlightRun} />
      <ProjectJourney
        scenarioId={scenario.id}
        projectName={scenario.name}
        siteName={scenario.siteName}
        stage="overview"
        proposalRunId={outputs ? run?.id : null}
      />

      <section className="ws-card" id="recommendation" aria-label="Recommendation">
        <p className="eyebrow">Recommendation</p>
        <h2>{outputs ? "Your recommended system" : "Your results are not ready yet"}</h2>
        {!outputs ? (
          <div>
            <p className="ws-muted">Complete your assessment to see an equipment recommendation and estimated savings.</p>
            <div className="scenario-toolbar project-section-actions">
              <Link className="primary-button" href={`/workspace/projects/${scenario.id}/assessment`}>
                Complete the assessment →
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* System Hardware Configuration */}
            {resolvedDraft && (
              <div className="recommendation-group">
                <h3 className="recommendation-group-title">
                  Recommended equipment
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
            <div className="recommendation-group">
              <h3 className="recommendation-group-title">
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
              <div className="recommendation-group">
                <h3 className="recommendation-group-title">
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
              <div className="scenario-toolbar project-section-actions">
                <Link className="primary-button" href={nextStep.proposal.href}>
                  Open client proposal document →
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

      <section className="ws-card" aria-label="Calculation History and Engineering Reports">
        <div className="run-history-heading">
          <div>
            <p className="eyebrow">Calculations and reports</p>
            <h2>Calculation history</h2>
          </div>
          <RequestRunButton scenarioId={scenario.id} tariffPreset={tariffPreset} />
        </div>

        {runs.length === 0 ? (
          <p className="ws-muted">No calculations yet.</p>
        ) : (
          <ul className="run-history">
            {runs.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{RUN_STATUS_LABELS[item.status] ?? item.status}</strong>
                  <p className="ws-muted">
                    <LocalTime date={item.createdAt} /> · {item.engineName} v{item.engineVersion}
                  </p>
                  {item.status === "failed" && <p role="status">{item.failureMessage ?? "The calculation could not finish. Please try again."}</p>}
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
