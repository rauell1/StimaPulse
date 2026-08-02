import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { listRuns } from "@/features/workspace/run-queries";
import { ScenarioActions } from "@/features/workspace/components/scenario-row-actions";
import {
  RequestRunButton,
  CancelRunButton,
  DeleteRunButton,
} from "@/features/workspace/components/run-controls";
import { marketFor } from "@/features/workspace/plan-draft";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";

export const dynamic = "force-dynamic";

export const metadata = { title: "Scenario | SafariCharge V2" };

function formatMoney(minor: number, currency: string, exponent: number) {
  return `${currency} ${(minor / 10 ** exponent).toLocaleString("en", { maximumFractionDigits: 0 })}`;
}

export default async function ScenarioPage({
  params,
}: {
  params: Promise<{ scenarioId: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null;

  const { scenarioId } = await params;
  const detail = await safeQuery("scenario detail", async () => {
    const [scenario, runs] = await Promise.all([
      getScenario(organization.id, scenarioId),
      listRuns(organization.id, scenarioId),
    ]);
    return { scenario, runs };
  });
  if (!detail.ok) return <DegradedNotice />;
  const { scenario, runs } = detail.data;
  // Foreign or missing ids are indistinguishable by design.
  if (!scenario) notFound();

  const run = scenario.latestRun;
  const outputs = run?.outputs ?? null;
  const market = scenario.draft ? marketFor(scenario.draft.countryCode) : null;
  const money = (minor: number) =>
    market ? formatMoney(minor, market.currency, market.minorUnitExponent) : `${minor}`;
  const canDelete = organization.role === "owner" || organization.role === "admin";

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> {scenario.siteName}
        </p>
        <h1>{scenario.name}</h1>
        <p className="ws-muted">
          Assumption version {scenario.assumptionVersion ?? "-"} · status{" "}
          {scenario.status}
        </p>
      </header>

      <div className="scenario-toolbar">
        <Link
          className="primary-button"
          href={`/workspace/simulate?scenario=${scenario.id}`}
        >
          Open simulator
        </Link>
        <Link className="primary-button" href={`/workspace/plan?scenario=${scenario.id}`}>
          Edit in Plan →
        </Link>
        <ScenarioActions scenarioId={scenario.id} canDelete={canDelete} />
      </div>

      <section className="ws-card" aria-label="Latest result">
        <h2>Latest result</h2>
        {!run || !outputs ? (
          <p className="ws-muted">No stored runs for this scenario yet.</p>
        ) : (
          <>
            <p className="preview-authority" role="note">
              {run.authority} · {run.engineName} v{run.engineVersion} ·{" "}
              {run.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
            </p>
            <dl className="preview-kpis">
              <div><dt>Solar</dt><dd>{outputs.dispatch.solarKwhDay.toFixed(1)} kWh/day</dd></div>
              <div><dt>Demand</dt><dd>{(outputs.dispatch.loadKwhDay + outputs.dispatch.evKwhDay).toFixed(1)} kWh/day</dd></div>
              <div><dt>Grid import</dt><dd>{outputs.dispatch.gridImportKwhDay.toFixed(1)} kWh/day</dd></div>
              <div>
                <dt>Renewable share</dt>
                <dd>{outputs.dispatch.renewableFrac === null ? "-" : `${(outputs.dispatch.renewableFrac * 100).toFixed(0)}%`}</dd>
              </div>
              <div><dt>SOC range</dt><dd>{(outputs.dispatch.minSocFrac * 100).toFixed(0)}-{(outputs.dispatch.maxSocFrac * 100).toFixed(0)}%</dd></div>
              {outputs.financial.baselineCostDayMinor > 0 && (
                <>
                  <div><dt>Daily saving</dt><dd>{money(outputs.financial.savingsDayMinor)}</dd></div>
                  <div><dt>NPV</dt><dd>{money(outputs.financial.npvMinor)}</dd></div>
                  <div>
                    <dt>Payback</dt>
                    <dd>{outputs.financial.simplePaybackYears === null ? "no payback" : `${outputs.financial.simplePaybackYears.toFixed(1)} yr`}</dd>
                  </div>
                </>
              )}
            </dl>
            {outputs.warnings.length > 0 && (
              <ul className="preview-warnings" aria-label="Warnings recorded with this run">
                {outputs.warnings.map((w) => (
                  <li key={w.code} className={`sev-${w.severity}`}>{w.message}</li>
                ))}
              </ul>
            )}
            <p className="ws-muted reproducibility-note">
              This run stored its exact inputs, engine version, and schema
              version - it can be reproduced or compared at any time.
            </p>
          </>
        )}
      </section>

      <section className="ws-card" aria-label="Run history">
        <h2>Run history</h2>
        <RequestRunButton scenarioId={scenario.id} />
        {runs.length === 0 ? (
          <p className="ws-muted">
            No runs recorded yet. Authoritative runs are queued, immutable,
            and deduplicated - identical inputs resolve to the same run.
          </p>
        ) : (
          <ul className="run-history">
            {runs.map((run) => (
              <li key={run.id}>
                <div>
                  <span className={`run-status run-${run.status}`}>{run.status}</span>{" "}
                  <strong>{run.authority}</strong> · {run.engineName} v{run.engineVersion}
                  <p className="ws-muted">
                    {run.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                    {run.failureMessage ? ` - ${run.failureMessage}` : ""}
                  </p>
                </div>
                {["queued", "running"].includes(run.status) && (
                  <CancelRunButton runId={run.id} />
                )}
                <span className="run-links">
                  {run.status === "succeeded" && run.outputs && (
                    <>
                      <span className="ws-badge">
                        {run.outputs.dispatch.solarKwhDay.toFixed(1)} kWh solar ·{" "}
                        {run.outputs.warnings.length} warnings
                      </span>
                      <Link
                        className="ws-badge"
                        href={`/workspace/projects/${scenario.id}/report/${run.id}`}
                      >
                        Report (PDF) →
                      </Link>
                      <a
                        className="ws-badge"
                        href={
                          run.artifactStatus === "succeeded" && run.artifactReportId
                            ? `/api/reports/${run.artifactReportId}/download`
                            : `/api/runs/${run.id}/export`
                        }
                        download
                      >
                        {run.artifactStatus === "succeeded"
                          ? "Download Archived Data (JSON) ↓"
                          : "Download Data (JSON) ↓"}
                      </a>
                      <Link
                        className="ws-badge"
                        href={`/workspace/projects/${scenario.id}/proposal/${run.id}`}
                      >
                        Proposal →
                      </Link>
                    </>
                  )}
                  <DeleteRunButton runId={run.id} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Link className="text-link" href="/workspace/projects">← All projects</Link>
    </main>
  );
}
