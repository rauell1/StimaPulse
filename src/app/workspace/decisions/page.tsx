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

export default async function DecisionsPage() {
  return <div>Decisions Page Placeholder</div>;
}
