import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { effectivePlan } from "@/lib/billing/plans";
import { getDecisionPlatformSummary, listAuditHistory, type MarketDataHistoryEntry } from "@/features/decision-platform/queries";
import { auditActionLabel } from "@/domain/market-data";
import { formatFinanceCaseForDisplay } from "@/domain/project-finance";
import { marketFor } from "@/features/workspace/plan-draft";
import { formatMoneyMinor } from "@/lib/format";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { RecordDeleteButton } from "@/features/workspace/components/record-delete-button";
import { SupplierInviteControls } from "@/features/workspace/components/supplier-invite-controls";
import { MarketDataReviewControls } from "@/features/workspace/components/market-data-review-controls";
import { MarketDataResubmitForm } from "@/features/workspace/components/market-data-resubmit-form";
import { 
  MarketDataForm,
  OptimizationRequestForm,
  FleetAssetForm,
  FinanceCaseForm,
  RfqForm,
  TelemetryConnectionForm
} from "@/features/workspace/components/delivery-forms";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import {
  deleteFinanceCaseAction,
  deleteFleetAssetAction,
  deleteMarketDataAction,
  deleteRfqAction,
  deleteTelemetryConnectionAction,
} from "@/features/decision-platform/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quotes and costs" };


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
  return (
    <span className={`settings-record-status ${STATUS_TONE[status] ?? "settings-status-neutral"}`}>
      {({queued: "Waiting to start", running: "Preparing results", succeeded: "Complete", failed: "Needs attention", degraded: "Needs attention", "in-review": "Needs review"} as Record<string, string>)[status] ?? status.replace(/-/g, " ")}
    </span>
  );
}

/** Recursive read-only renderer for a record's stored payload. */
function JsonDetail({ data }: { data: unknown }) {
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
    if (entries.length === 0) return <span className="record-json-empty">{"{}"}</span>;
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
}

/** Audit-trail timeline lines (oldest first), with actor attribution. */
function RecordHistoryTimeline({ history }: { history: MarketDataHistoryEntry[] }) {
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
            <h4>Technical record details</h4>
            <JsonDetail data={payload} />
          </div>
        )}
      </div>
    </details>
  );
}

export default async function DecisionsPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string; section?: string }>;
}) {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");

  let fetchError = false;
  let summary: Awaited<ReturnType<typeof getDecisionPlatformSummary>> | null = null;
  let marketHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let fleetHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let financeHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let rfqHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let telemetryHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let studyHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};

  try {
    summary = await getDecisionPlatformSummary(context.organization.id);
    [marketHistory, fleetHistory, financeHistory, rfqHistory, telemetryHistory, studyHistory] = await Promise.all([
      listAuditHistory(context.organization.id, "market_data_record", summary.recentMarketData.map((record) => record.id)),
      listAuditHistory(context.organization.id, "fleet_asset", summary.recentFleetAssets.map((asset) => asset.id)),
      listAuditHistory(context.organization.id, "finance_case", summary.recentFinanceCases.map((item) => item.id)),
      listAuditHistory(context.organization.id, "procurement_rfq", summary.recentRfqs.map((rfq) => rfq.id)),
      listAuditHistory(context.organization.id, "telemetry_connection", summary.recentTelemetryConnections.map((connection) => connection.id)),
      listAuditHistory(context.organization.id, "optimization_study", summary.recentStudies.map((study) => study.id)),
    ]);
  } catch {
    fetchError = true;
  }

  if (fetchError || !summary) return <DegradedNotice />;

  const hasSites = summary.siteOptions.length > 0;
  const hasScenarios = summary.scenarioOptions.length > 0;
  const params = await searchParams;
  const requestedScenarioId = params.scenario;
  const sections = [
    {id: "procurement", label: "Supplier quotes"}, {id: "finance", label: "Project costs"},
    {id: "operations", label: "Equipment monitoring"}, {id: "optimize", label: "Compare system sizes"},
    {id: "fleet", label: "Vehicles and chargers"}, {id: "market-data", label: "Prices and sources"},
  ];
  const activeSection = sections.some(section => section.id === params.section) ? params.section : "procurement";
  // These tasks are Pro features (see PREMIUM_ACTIONS in lib/authz/policy.ts).
  // On Free, show why and how to upgrade instead of a form that would be refused.
  const proSections = new Set(["procurement", "finance", "operations", "optimize", "fleet"]);
  const isFree = effectivePlan(context.organization) === "free";
  const proLocked = isFree && proSections.has(activeSection ?? "");
  const proHeadings: Record<string, string> = {
    procurement: "Supplier quotes are part of Pro.",
    finance: "Project cost checks are part of Pro.",
    operations: "Equipment monitoring is part of Pro.",
    optimize: "Comparing system sizes is part of Pro.",
    fleet: "Vehicles and chargers are part of Pro.",
  };
  const sectionHref = (section: string) => `/workspace/decisions?section=${section}${requestedScenarioId ? `&scenario=${encodeURIComponent(requestedScenarioId)}` : ""}`;
  const selectedScenario = summary.scenarioOptions.find((item) => item.id === requestedScenarioId);
  const selectedScenarioId = selectedScenario?.id;

  // Quotes and costs belong to one option. Without a valid option, ask which
  // one instead of showing forms that are not tied to anything.
  if (!selectedScenario) {
    return (
      <main>
        <header className="ws-header">
          <p className="eyebrow"><span /> Quotes and costs</p>
          <h1>Choose the option you want quotes or costs for</h1>
          <p className="ws-muted">Supplier quotes and cost checks are made for one option of a project.</p>
        </header>
        {hasScenarios ? (
          <ul className="settings-records" aria-label="Your options">
            {summary.scenarioOptions.map((option) => (
              <li key={option.id}>
                <div className="settings-record-row">
                  <Link href={`/workspace/decisions?section=${activeSection}&scenario=${encodeURIComponent(option.id)}`}>
                    <strong>{option.name}</strong>
                  </Link>
                  <span className="ws-muted">{option.siteName}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <section className="ws-card">
            <h2>You have no options yet.</h2>
            <p className="ws-muted">Complete an assessment for a project first. You can then ask suppliers to quote for it.</p>
            <p><Link className="primary-button" href="/workspace/plan">Start an assessment</Link></p>
          </section>
        )}
      </main>
    );
  }

  // The journey links "4. Proposal" to the option's latest calculated
  // proposal, the same run the project pages use.
  let proposalRunId: string | null = null;
  try {
    const detail = await getScenario(context.organization.id, selectedScenario.id);
    proposalRunId = detail?.latestRun?.outputs ? detail.latestRun.id : null;
  } catch {
    proposalRunId = null;
  }

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> Quotes and costs</p>
        <h1>Get supplier quotes and check costs.</h1>
        <p className="ws-muted">Ask suppliers to quote for your project, check project costs, or connect installed equipment. Choose one task below.</p>
      </header>

      <ProjectJourney scenarioId={selectedScenario.id} projectName={selectedScenario.name} siteName={selectedScenario.siteName} stage="delivery" proposalRunId={proposalRunId} />
      <p className="delivery-switch"><Link className="text-link" href="/workspace/decisions">Change project option</Link></p>

      {context.organization.role !== "viewer" ? <div>
          <nav className="delivery-toc" aria-label="Project tasks">
            {sections.map(section => <Link key={section.id} href={sectionHref(section.id)} aria-current={activeSection === section.id ? "page" : undefined}>{section.label}{isFree && proSections.has(section.id) ? <span className="pro-badge">Pro</span> : null}</Link>)}
          </nav>
          <div className="settings-grid simple-task-grid">
        {proLocked ? (
        <section className="settings-card">
          <p className="eyebrow">Pro</p><h2>{proHeadings[activeSection ?? ""] ?? "This is part of Pro."}</h2>
          <p className="ws-muted">On the Free plan you can plan projects, compare options and share web reports. Pro adds supplier quotes, cost checks, system size comparison and monitoring for your whole organization.</p>
          <p><Link className="primary-button" href="/workspace/subscription">See Pro and request it</Link></p>
        </section>
        ) : <>

        {activeSection === "market-data" && (
        <section className="settings-card" id="market-data">
          <p className="eyebrow">Market data</p><h2>Electricity prices and other sources</h2>
          <p className="ws-muted">See the <Link href="/workspace/electricity-prices">electricity prices we use</Link> for new assessments. To add a price or source of your own, submit a sourced record for independent review. Submission does not activate it.</p>
          <MarketDataForm />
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
        )}

        {activeSection === "optimize" && (
        <section className="settings-card" id="optimize">
          <p className="eyebrow">Optimize</p><h2>Compare system sizes</h2>
          <p className="ws-muted">Compare system sizes and equipment combinations using your reviewed prices. Results appear below when the comparison is complete.</p>
          <OptimizationRequestForm
            selectedScenarioId={selectedScenarioId}
            hasScenarios={hasScenarios}
            scenarioOptions={summary.scenarioOptions}
          />
          {summary.recentStudies.length > 0 && (
            <ul className="settings-records">
              {summary.recentStudies.map((study) => (
                <li key={study.id}>
                  <div className="settings-record-row">
                    <span><strong>{({balanced: "Balanced", "lowest-lifecycle-cost": "Lowest overall cost", "highest-resilience": "Most reliable power", "lowest-emissions": "Cleaner energy"} as Record<string, string>)[study.objective] ?? "Equipment comparison"}</strong> · {new Date(study.createdAt).toISOString().slice(0, 10)}</span>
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
        )}

        {activeSection === "fleet" && (
        <section className="settings-card" id="fleet">
          <p className="eyebrow">Fleet</p><h2>Vehicles and chargers</h2>
          <FleetAssetForm
            hasSites={hasSites}
            siteOptions={summary.siteOptions}
          />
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
        )}

        {activeSection === "finance" && (
        <section className="settings-card" id="finance">
          <p className="eyebrow">Finance</p><h2>Check project costs</h2>
          <FinanceCaseForm
            selectedScenarioId={selectedScenarioId}
            hasScenarios={hasScenarios}
            scenarioOptions={summary.scenarioOptions}
          />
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
        )}

        {activeSection === "procurement" && (
        <section className="settings-card" id="procurement">
          <p className="eyebrow">Procurement</p><h2>Request supplier quotes</h2>
          <RfqForm
            selectedScenarioId={selectedScenarioId}
            hasScenarios={hasScenarios}
            scenarioOptions={summary.scenarioOptions}
          />
          {summary.recentRfqs.length > 0 && (
            <ul className="settings-records">
              {summary.recentRfqs.map((rfq) => (
                <li key={rfq.id}>
                  <div className="settings-record-row">
                    <span><strong>{rfq.title}</strong> · {rfq.scenarioName} · {rfq.evaluationCurrency}</span>
                    <span className="settings-record-side">
                      <StatusBadge status={rfq.status} />
                      <RecordDeleteButton action={deleteRfqAction} recordId={rfq.id} confirmMessage="Delete this supplier request? This cannot be undone." />
                    </span>
                  </div>
                  <RecordDetails history={rfqHistory[rfq.id] ?? []} payload={{ status: rfq.status, lines: rfq.lines }} />
                  
                  {summary.recentSupplierQuotes.filter(q => q.rfqId === rfq.id).length > 0 && (
                    <div style={{ padding: "12px", background: "var(--bg-body)", marginTop: "12px", borderRadius: "6px" }}>
                      <h5 style={{ margin: "0 0 12px 0" }}>Submitted Quotations</h5>
                      <table className="report-table">
                        <thead>
                          <tr>
                            <th>Received At</th>
                            <th>Currency</th>
                            <th>Total Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {summary.recentSupplierQuotes.filter(q => q.rfqId === rfq.id).map(quote => (
                            <tr key={quote.id}>
                              <td>{new Date(quote.submittedAt).toLocaleDateString()}</td>
                              <td>{quote.currency}</td>
                              <td>{/* Assumes quote has a totalPrice field */ ((quote.quote as Record<string, unknown>)?.totalPrice as number)?.toLocaleString() ?? "View details"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {rfq.status !== 'closed' && rfq.status !== 'awarded' && <SupplierInviteControls rfqId={rfq.id} />}
                </li>
              ))}
            </ul>
          )}
        </section>
        )}

        {activeSection === "operations" && (
        <section className="settings-card" id="operations">
          <p className="eyebrow">Monitoring</p><h2>Connect your equipment</h2>
          <p className="ws-muted">Choose your equipment provider. Monitoring starts after the connection is set up and verified.</p>
          <TelemetryConnectionForm
            hasSites={hasSites}
            siteOptions={summary.siteOptions}
          />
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
        )}
        </>}
        </div>
      </div> : (
        <section className="ws-card">
          <h2>You can view project records.</h2>
          <p className="ws-muted">Ask your project administrator to update costs, quotes, or equipment connections.</p>
        </section>
      )}
    </main>
  );
}
