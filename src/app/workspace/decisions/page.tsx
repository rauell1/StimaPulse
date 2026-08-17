import Link from "next/link";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getDecisionPlatformSummary, listAuditHistory, type MarketDataHistoryEntry } from "@/features/decision-platform/queries";
import { auditActionLabel } from "@/domain/market-data";
import { formatFinanceCaseForDisplay } from "@/domain/project-finance";
import { marketFor } from "@/features/workspace/plan-draft";
import { formatMoneyMinor } from "@/lib/format";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { FormWithState } from "@/features/workspace/components/form-with-state";
import { RecordDeleteButton } from "@/features/workspace/components/record-delete-button";
import { MarketDataReviewControls } from "@/features/workspace/components/market-data-review-controls";
import { MarketDataResubmitForm } from "@/features/workspace/components/market-data-resubmit-form";
import { OptimizationControls } from "@/features/workspace/components/optimization-controls";
import {
  createFinanceCaseAction,
  createFleetAssetAction,
  createMarketDataAction,
  createRfqAction,
  createTelemetryConnectionAction,
  deleteFinanceCaseAction,
  deleteFleetAssetAction,
  deleteMarketDataAction,
  deleteRfqAction,
  deleteTelemetryConnectionAction,
  requestOptimizationStudyAction,
} from "@/features/decision-platform/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Delivery | SafariCharge" };

function SelectOptions({ options }: { options: Array<{ id: string; name: string; siteName?: string }> }) {
  try {
    return options.map((option) => <option key={option.id} value={option.id}>{option.siteName ? `${option.siteName} - ` : ""}{option.name}</option>);
  } catch (err) {
    return <option disabled>Error in SelectOptions: {String(err)}</option>;
  }
}

const STATUS_TONE: Record<string, string> = {
  approved: "settings-status-ok",
  active: "settings-status-ok",
  succeeded: "settings-status-ok",
  awarded: "settings-status-ok",
  "in-review": "settings-status-warn",
  queued: "settings-status-warn",
  running: "settings-status-warn",
  pending: "settings-status-warn",
  degraded: "settings-status-warn",
  rejected: "settings-status-bad",
  failed: "settings-status-bad",
  draft: "settings-status-neutral",
  planned: "settings-status-neutral",
  cancelled: "settings-status-neutral",
  closed: "settings-status-neutral",
  superseded: "settings-status-neutral",
  disabled: "settings-status-neutral",
};

function StatusBadge({ status }: { status: string }) {
  try {
    return (
      <span className={`settings-record-status ${STATUS_TONE[status] ?? "settings-status-neutral"}`}>
        {status.replace(/-/g, " ")}
      </span>
    );
  } catch (err) {
    return <span style={{ color: "red" }}>Error in StatusBadge</span>;
  }
}

/** Recursive read-only renderer for a record's stored payload. */
function JsonDetail({ data }: { data: unknown }) {
  try {
    if (data === null || data === undefined) {
      return <span className="record-json-empty">null</span>;
    }
    if (typeof data === "object") {
      if (Array.isArray(data)) {
        if (data.length === 0) return <span className="record-json-empty">[]</span>;
        return (
          <ul className="record-json-list">
            {data.map((item, index) => (
              <li key={index}><JsonDetail data={item} /></li>
            ))}
          </ul>
        );
      }
      const entries = Object.entries(data as Record<string, unknown>);
      if (entries.length === 0) return <span className="record-json-empty">{}</span>;
      return (
        <dl className="record-json">
          {entries.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd><JsonDetail data={value} /></dd>
            </div>
          ))}
        </dl>
      );
    }
    return <span>{String(data)}</span>;
  } catch (err) {
    return <span style={{ color: "red" }}>Error in JsonDetail: {String(err)}</span>;
  }
}

/** Audit-trail timeline lines (oldest first), with actor attribution. */
function RecordHistoryTimeline({ history }: { history: MarketDataHistoryEntry[] }) {
  try {
    if (history.length === 0) return null;
    return (
      <ul className="record-history-timeline">
        {history.map((entry, index) => {
          const d = typeof entry.createdAt === "string" ? new Date(entry.createdAt) : entry.createdAt;
          return (
            <li key={index}>
              <span>{auditActionLabel(entry.action)}{entry.actorName ? ` · ${entry.actorName}` : ""}</span>
              <time dateTime={d.toISOString()}>
                {d.toISOString().slice(0, 16).replace("T", " ")} UTC
              </time>
            </li>
          );
        })}
      </ul>
    );
  } catch (err) {
    return <div style={{ color: "red" }}>Error in RecordHistoryTimeline: {String(err)}</div>;
  }
}

/** Finance payload with minor-unit money rendered in the market currency. */
function financePayload(item: {
  assumptions: unknown;
  results: unknown;
  countryCode: string;
}) {
  try {
    const market = marketFor(item.countryCode);
    return formatFinanceCaseForDisplay(
      { assumptions: item.assumptions, results: item.results },
      (minor) =>
        formatMoneyMinor(
          minor,
          market.currency,
          market.minorUnitExponent,
          market.countryCode,
        ),
    );
  } catch (err: unknown) {
    return {
      error: "Failed to load finance case data",
      message: err instanceof Error ? err.message : String(err),
      assumptions: item.assumptions,
      results: item.results,
    };
  }
}

/**
 * Collapsible detail view under a record row: the audit trail and the
 * record's stored data, when either exists.
 */
function RecordDetails({
  history,
  payload,
}: {
  history: MarketDataHistoryEntry[];
  payload?: unknown;
}) {
  try {
    const hasPayload =
      payload !== null &&
      payload !== undefined &&
      typeof payload === "object" &&
      Object.keys(payload as object).length > 0;
    if (history.length === 0 && !hasPayload) return null;
    return (
      <details className="record-details">
        <summary>Details</summary>
        <div className="record-details-body">
          {history.length > 0 && (
            <div>
              <h4>Review history</h4>
              <RecordHistoryTimeline history={history} />
            </div>
          )}
          {hasPayload && (
            <div>
              <h4>Record data</h4>
              <JsonDetail data={payload} />
            </div>
          )}
        </div>
      </details>
    );
  } catch (err) {
    return <div style={{ color: "red" }}>Error in RecordDetails: {String(err)}</div>;
  }
}

export default async function DecisionsPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string }>;
}) {
  const context = await getWorkspaceContext();
  if (!context?.organization) return null;

  try {
    const summary = await getDecisionPlatformSummary(context.organization.id);
    const historyDict = await Promise.all([
      listAuditHistory(context.organization.id, "market_data_record", summary.recentMarketData.map((record) => record.id)),
      listAuditHistory(context.organization.id, "fleet_asset", summary.recentFleetAssets.map((asset) => asset.id)),
      listAuditHistory(context.organization.id, "finance_case", summary.recentFinanceCases.map((item) => item.id)),
      listAuditHistory(context.organization.id, "procurement_rfq", summary.recentRfqs.map((rfq) => rfq.id)),
      listAuditHistory(context.organization.id, "telemetry_connection", summary.recentTelemetryConnections.map((connection) => connection.id)),
      listAuditHistory(context.organization.id, "optimization_study", summary.recentStudies.map((study) => study.id)),
    ]);

    const [marketHistory, fleetHistory, financeHistory, rfqHistory, telemetryHistory, studyHistory] = historyDict;
    const hasSites = summary.siteOptions.length > 0;
    const hasScenarios = summary.scenarioOptions.length > 0;
    const requestedScenarioId = (await searchParams).scenario;
    const selectedScenarioId = summary.scenarioOptions.some((item) => item.id === requestedScenarioId)
      ? requestedScenarioId
      : undefined;

    return (
      <main>
        <header className="ws-header">
          <p className="eyebrow"><span /> Delivery</p>
          <h1>Move the recommendation toward implementation.</h1>
          <p className="ws-muted">Bring finance, suppliers, mobility assets and performance evidence together when the client is ready.</p>
        </header>

        {selectedScenarioId && <ProjectJourney scenarioId={selectedScenarioId} stage="delivery" />}

        <section className="journey-grid" aria-label="Delivery workflow">
          <article className="journey-card"><strong>Finance</strong><p>Test how the project could be funded and paid back.</p></article>
          <article className="journey-card"><strong>Suppliers</strong><p>Prepare a private request and compare compliant offers.</p></article>
          <article className="journey-card"><strong>Commission</strong><p>Connect operational data after installation and verify performance.</p></article>
        </section>

        <section className="ws-stats" aria-label="Decision platform records">
          <article><strong>{summary.marketRecords}</strong><span>market records</span></article>
          <article><strong>{summary.optimizationStudies}</strong><span>optimization studies</span></article>
          <article><strong>{summary.fleetAssets}</strong><span>mobility assets</span></article>
          <article><strong>{summary.financeCases}</strong><span>finance cases</span></article>
          <article><strong>{summary.rfqs}</strong><span>RFQs</span></article>
          <article><strong>{summary.telemetryConnections}</strong><span>telemetry connections</span></article>
        </section>

        {context.organization.role !== "viewer" ? <details className="advanced-disclosure">
          <summary>Advanced delivery tools and records</summary>
          <div className="advanced-content"><div className="settings-grid">
          <section className="settings-card">
            <p className="eyebrow">Phase 2</p><h2>Trusted market data</h2>
            <p className="ws-muted">Submit a sourced record for independent review. Submission does not activate it.</p>
            <FormWithState action={createMarketDataAction} className="settings-form">
              {(pending) => (
                <>
                  <label>Type<select name="type" required><option value="tariff">Tariff</option><option value="fuel-price">Fuel price</option><option value="grid-emissions">Grid emissions</option><option value="outage-profile">Outage profile</option></select></label>
                  <label>Country code<input name="countryCode" required maxLength={2} placeholder="KE" /></label>
                  <label>Utility<input name="utility" placeholder="Utility or regulator" /></label>
                  <label>Currency<input name="currency" maxLength={3} placeholder="KES" /></label>
                  <label>Version<input name="version" required placeholder="2026-08" /></label>
                  <label>Effective from<input name="effectiveFrom" type="date" required /></label>
                  <label>Source title<input name="sourceTitle" required /></label>
                  <label>Source URL<input name="sourceUrl" type="url" required /></label>
                  <label>Value<input name="value" required /></label>
                  <button className="primary-button" type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit for review"}</button>
                </>
              )}
            </FormWithState>
            {summary.recentMarketData.length > 0 && (
              <ul className="settings-records">
                {summary.recentMarketData.map((record) => (
                  <li key={record.id}>
                    <div className="settings-record-row">
                      <span><strong>{record.sourceTitle}</strong> · {record.type} · {record.countryCode}{record.utility ? ` · ${record.utility}` : ""} · v{record.version}</span>
                      <span className="settings-record-side">
                        <StatusBadge status={record.reviewStatus} />
                        {record.reviewStatus === "in-review" && (
                          <MarketDataReviewControls recordId={record.id} />
                        )}
                        <RecordDeleteButton action={deleteMarketDataAction} recordId={record.id} confirmMessage="Delete this market data record? This cannot be undone." />
                      </span>
                    </div>
                    {record.reviewStatus === "rejected" && (
                      <>
                        {record.notes ? (
                          <p className="record-rejection-reason" role="note">
                            <strong>Rejected:</strong> {record.notes}
                          </p>
                        ) : null}
                        <RecordDetails history={marketHistory[record.id] ?? []} payload={record.payload} />
                        <details className="record-resubmit">
                          <summary>Resubmit after editing</summary>
                          <MarketDataResubmitForm record={{
                            id: record.id,
                            utility: record.utility,
                            currency: record.currency,
                            version: record.version,
                            effectiveFrom: record.effectiveFrom,
                            sourceUrl: record.sourceUrl,
                            sourceTitle: record.sourceTitle,
                            value: String((record.payload as { value?: unknown } | null)?.value ?? ""),
                            notes: record.notes,
                          }} />
                        </details>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="settings-card">
            <p className="eyebrow">Phase 3</p><h2>Optimize a scenario</h2>
            <p className="ws-muted">Runs a constrained annual search through the signed background-job path.</p>
            <FormWithState action={requestOptimizationStudyAction} className="settings-form">
              {(pending) => (
                <>
                  <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={summary.scenarioOptions} /></select></label>
                  <OptimizationControls />
                  <button className="primary-button" disabled={!hasScenarios || pending} type="submit">{pending ? "Starting…" : "Start optimization"}</button>
                </>
              )}
            </FormWithState>
            {summary.recentStudies.length > 0 && (
              <ul className="settings-records">
                {summary.recentStudies.map((study) => (
                  <li key={study.id}>
                    <div className="settings-record-row">
                      <span><strong>{study.objective}</strong> · {new Date(study.createdAt).toISOString().slice(0, 10)}</span>
                      <span className="settings-record-side">
                        {study.status === "succeeded" && (
                          <Link className="study-results-link" href={`/workspace/decisions/optimization/${study.id}`}>View results</Link>
                        )}
                        <StatusBadge status={study.status} />
                      </span>
                    </div>
                    <RecordDetails history={studyHistory[study.id] ?? []} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="settings-card">
            <p className="eyebrow">Phase 4</p><h2>Fleet and depot assets</h2>
            <FormWithState action={createFleetAssetAction} className="settings-form">
              {(pending) => (
                <>
                  <label>Site<select name="siteId" required disabled={!hasSites}><SelectOptions options={summary.siteOptions} /></select></label>
                  <label>Asset type<select name="assetType"><option value="vehicle">Vehicle</option><option value="charger">Charger</option><option value="swap-cabinet">Swap cabinet</option><option value="transformer">Transformer</option></select></label>
                  <label>Name<input name="name" required /></label>
                  <button className="primary-button" disabled={!hasSites || pending} type="submit">{pending ? "Adding…" : "Add asset"}</button>
                </>
              )}
            </FormWithState>
            {summary.recentFleetAssets.length > 0 && (
              <ul className="settings-records">
                {summary.recentFleetAssets.map((asset) => (
                  <li key={asset.id}>
                    <div className="settings-record-row">
                      <span><strong>{asset.name}</strong> · {asset.assetType} · {asset.siteName}</span>
                      <span className="settings-record-side">
                        <StatusBadge status={asset.status} />
                        <RecordDeleteButton action={deleteFleetAssetAction} recordId={asset.id} confirmMessage="Delete this asset? This cannot be undone." />
                      </span>
                    </div>
                    <RecordDetails history={fleetHistory[asset.id] ?? []} payload={asset.specifications} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="settings-card">
            <p className="eyebrow">Phase 5</p><h2>Finance case</h2>
            <FormWithState action={createFinanceCaseAction} className="settings-form">
              {(pending) => (
                <>
                  <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={summary.scenarioOptions} /></select></label>
                  <label>Name<input name="name" required /></label>
                  <label>CAPEX, minor units<input name="capexMinor" type="number" min="0" required /></label>
                  <label>Annual revenue<input name="annualRevenueMinor" type="number" min="0" required /></label>
                  <label>Annual operating cost<input name="annualOperatingCostMinor" type="number" min="0" required /></label>
                  <button className="primary-button" disabled={!hasScenarios || pending} type="submit">{pending ? "Evaluating…" : "Evaluate cash case"}</button>
                </>
              )}
            </FormWithState>
            {summary.recentFinanceCases.length > 0 && (
              <ul className="settings-records">
                {summary.recentFinanceCases.map((item) => (
                  <li key={item.id}>
                    <div className="settings-record-row">
                      <span><strong>{item.name}</strong> · {item.scenarioName} · {item.structureType} structure</span>
                      <span className="settings-record-side">
                        <RecordDeleteButton action={deleteFinanceCaseAction} recordId={item.id} confirmMessage="Delete this finance case? This cannot be undone." />
                      </span>
                    </div>
                    <RecordDetails history={financeHistory[item.id] ?? []} payload={financePayload(item)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="settings-card">
            <p className="eyebrow">Phase 6</p><h2>Private procurement</h2>
            <FormWithState action={createRfqAction} className="settings-form">
              {(pending) => (
                <>
                  <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={summary.scenarioOptions} /></select></label>
                  <label>RFQ title<input name="title" required /></label>
                  <label>Evaluation currency<input name="currency" required maxLength={3} /></label>
                  <button className="primary-button" disabled={!hasScenarios || pending} type="submit">{pending ? "Creating…" : "Create draft RFQ"}</button>
                </>
              )}
            </FormWithState>
            {summary.recentRfqs.length > 0 && (
              <ul className="settings-records">
                {summary.recentRfqs.map((rfq) => (
                  <li key={rfq.id}>
                    <div className="settings-record-row">
                      <span><strong>{rfq.title}</strong> · {rfq.scenarioName} · {rfq.evaluationCurrency}</span>
                      <span className="settings-record-side">
                        <StatusBadge status={rfq.status} />
                        <RecordDeleteButton action={deleteRfqAction} recordId={rfq.id} confirmMessage="Delete this RFQ? This cannot be undone." />
                      </span>
                    </div>
                    <RecordDetails history={rfqHistory[rfq.id] ?? []} payload={{ status: rfq.status, lines: rfq.lines }} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="settings-card">
            <p className="eyebrow">Phase 7</p><h2>Operational evidence</h2>
            <p className="ws-muted">Connections remain pending until ownership and credentials are verified.</p>
            <FormWithState action={createTelemetryConnectionAction} className="settings-form">
              {(pending) => (
                <>
                  <label>Site<select name="siteId" required disabled={!hasSites}><SelectOptions options={summary.siteOptions} /></select></label>
                  <label>Provider<select name="provider"><option value="victron-vrm">Victron VRM</option><option value="generic-csv">Generic interval CSV</option><option value="ocpp">OCPP provider</option></select></label>
                  <label>External site ID<input name="externalSiteId" required /></label>
                  <button className="primary-button" disabled={!hasSites || pending} type="submit">{pending ? "Creating…" : "Create pending connection"}</button>
                </>
              )}
            </FormWithState>
            {summary.recentTelemetryConnections.length > 0 && (
              <ul className="settings-records">
                {summary.recentTelemetryConnections.map((connection) => (
                  <li key={connection.id}>
                    <div className="settings-record-row">
                      <span><strong>{connection.externalSiteId}</strong> · {connection.provider} · {connection.siteName}</span>
                      <span className="settings-record-side">
                        <StatusBadge status={connection.status} />
                        <RecordDeleteButton action={deleteTelemetryConnectionAction} recordId={connection.id} confirmMessage="Delete this connection? This cannot be undone." />
                      </span>
                    </div>
                    <RecordDetails history={telemetryHistory[connection.id] ?? []} payload={connection.configuration} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          </div></div>
        </details> : (
          <section className="ws-card">
            <h2>Delivery records are view-only.</h2>
            <p className="ws-muted">Ask an organization member to create finance, supplier or monitoring records.</p>
          </section>
        )}
      </main>
    );
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    const errorStack = err instanceof Error ? err.stack : null;
    return (
      <div className="workspace-page shell decisions-dashboard" style={{ padding: '2rem' }}>
        <h1>Server Error in DecisionsPage Render</h1>
        <p style={{ color: 'red' }}><strong>Message:</strong> {errorMsg}</p>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem', background: '#f5f5f5', padding: '1rem', marginTop: '1rem' }}>{errorStack}</pre>
      </div>
    );
  }
}
