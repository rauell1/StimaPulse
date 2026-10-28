/** The task sections of the quotes and costs page, one per tab. */

import Link from "next/link";
import { deleteFinanceCaseAction, deleteFleetAssetAction, deleteMarketDataAction, deleteRfqAction, deleteTelemetryConnectionAction } from "@/features/decision-platform/actions";
import type { getDecisionPlatformSummary, listAuditHistory } from "@/features/decision-platform/queries";
import { FinanceCaseForm, FleetAssetForm, MarketDataForm, OptimizationRequestForm, RfqForm, TelemetryConnectionForm } from "@/features/workspace/components/delivery-forms";
import { MarketDataResubmitForm } from "@/features/workspace/components/market-data-resubmit-form";
import { MarketDataReviewControls } from "@/features/workspace/components/market-data-review-controls";
import { RecordDeleteButton } from "@/features/workspace/components/record-delete-button";
import { SupplierInviteControls } from "@/features/workspace/components/supplier-invite-controls";
import { RecordDetails, StatusBadge, financePayload } from "./record-details";

/** This option's records first; the rest of the organization's are folded under "Other options". */
function splitByOption<T extends { scenarioId: string }>(records: readonly T[], scenarioId: string | undefined): [T[], T[]] {
  if (!scenarioId) return [[...records], []];
  return [records.filter(record => record.scenarioId === scenarioId), records.filter(record => record.scenarioId !== scenarioId)];
}

function OtherOptions({ count, children }: { count: number; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <details className="advanced-disclosure delivery-other-options">
      <summary>Other options ({count})</summary>
      {children}
    </details>
  );
}

interface SectionProps {
  summary: Awaited<ReturnType<typeof getDecisionPlatformSummary>>;
  /** Review history for the records this section lists, by record ID. */
  history: Awaited<ReturnType<typeof listAuditHistory>>;
  selectedScenarioId: string | undefined;
  hasScenarios: boolean;
  hasSites: boolean;
}

export function MarketDataSection({ summary, history }: Pick<SectionProps, "summary" | "history">) {
  return (
    <section className="settings-card" id="market-data">
      <p className="eyebrow">Market data</p><h2>Electricity prices and other sources</h2>
      <p className="ws-muted">See the <Link href="/workspace/electricity-prices">electricity prices we use</Link> for full assessments. To add a price or source of your own, submit a sourced record for independent review. Submission does not activate it.</p>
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
                  <RecordDetails history={history[record.id] ?? []} payload={record.payload} />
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
  );
}

export function OptimizeSection({ summary, history, selectedScenarioId, hasScenarios }: Pick<SectionProps, "summary" | "history" | "selectedScenarioId" | "hasScenarios">) {
  return (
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
              <RecordDetails history={history[study.id] ?? []} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function FleetSection({ summary, history, hasSites }: Pick<SectionProps, "summary" | "history" | "hasSites">) {
  return (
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
              <RecordDetails history={history[asset.id] ?? []} payload={asset.specifications} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function FinanceSection({ summary, history, selectedScenarioId, hasScenarios }: Pick<SectionProps, "summary" | "history" | "selectedScenarioId" | "hasScenarios">) {
  return (
    <section className="settings-card" id="finance">
      <p className="eyebrow">Finance</p><h2>Check project costs</h2>
      <FinanceCaseForm
        selectedScenarioId={selectedScenarioId}
        hasScenarios={hasScenarios}
        scenarioOptions={summary.scenarioOptions}
      />
      {(() => {
        const [mine, others] = splitByOption(summary.recentFinanceCases, selectedScenarioId);
        const list = (items: typeof mine) => (
          <ul className="settings-records">
            {items.map((item) => (
              <li key={item.id}>
                <div className="settings-record-row">
                  <span><strong>{item.name}</strong> · {item.scenarioName} · {item.structureType} structure</span>
                  <span className="settings-record-side">
                    <RecordDeleteButton action={deleteFinanceCaseAction} recordId={item.id} confirmMessage="Delete this finance case? This cannot be undone." />
                  </span>
                </div>
                <RecordDetails history={history[item.id] ?? []} payload={financePayload(item)} />
              </li>
            ))}
          </ul>
        );
        return <>{mine.length > 0 && list(mine)}<OtherOptions count={others.length}>{list(others)}</OtherOptions></>;
      })()}
    </section>
  );
}

export function ProcurementSection({ summary, history, selectedScenarioId, hasScenarios }: Pick<SectionProps, "summary" | "history" | "selectedScenarioId" | "hasScenarios">) {
  return (
    <section className="settings-card" id="procurement">
      <p className="eyebrow">Procurement</p><h2>Request supplier quotes</h2>
      <RfqForm
        selectedScenarioId={selectedScenarioId}
        hasScenarios={hasScenarios}
        scenarioOptions={summary.scenarioOptions}
      />
      {(() => {
        const [mine, others] = splitByOption(summary.recentRfqs, selectedScenarioId);
        const list = (items: typeof mine) => (
          <ul className="settings-records">
          {items.map((rfq) => (
            <li key={rfq.id}>
              <div className="settings-record-row">
                <span><strong>{rfq.title}</strong> · {rfq.scenarioName} · {rfq.evaluationCurrency}</span>
                <span className="settings-record-side">
                  <StatusBadge status={rfq.status} />
                  <RecordDeleteButton action={deleteRfqAction} recordId={rfq.id} confirmMessage="Delete this supplier request? This cannot be undone." />
                </span>
              </div>
              <RecordDetails history={history[rfq.id] ?? []} payload={{ status: rfq.status, lines: rfq.lines }} />
              
              {summary.recentSupplierQuotes.filter(q => q.rfqId === rfq.id).length > 0 && (
                <div className="rfq-quotes">
                  <h5>Submitted Quotations</h5>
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
        );
        return <>{mine.length > 0 && list(mine)}<OtherOptions count={others.length}>{list(others)}</OtherOptions></>;
      })()}
    </section>
  );
}

export function OperationsSection({ summary, history, hasSites }: Pick<SectionProps, "summary" | "history" | "hasSites">) {
  return (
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
              <RecordDetails history={history[connection.id] ?? []} payload={connection.configuration} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
