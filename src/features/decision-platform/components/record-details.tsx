import { auditActionLabel } from "@/domain/market-data";
import { formatFinanceCaseForDisplay } from "@/domain/project-finance";
import type { MarketDataHistoryEntry } from "@/features/decision-platform/queries";
import { marketFor } from "@/features/workspace/plan-draft";
import { formatMoneyMinor } from "@/lib/format";

/** Status labels and expandable details shared by the record lists on the quotes and costs page. */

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

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`settings-record-status ${STATUS_TONE[status] ?? "settings-status-neutral"}`}>
      {({queued: "Waiting to start", running: "Preparing results", succeeded: "Complete", failed: "Needs attention", degraded: "Needs attention", "in-review": "Needs review"} as Record<string, string>)[status] ?? status.replace(/-/g, " ")}
    </span>
  );
}

/** Recursive read-only renderer for a record's stored payload. */
export function JsonDetail({ data }: { data: unknown }) {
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
export function RecordHistoryTimeline({ history }: { history: MarketDataHistoryEntry[] }) {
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
export function financePayload(item: {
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
export function RecordDetails({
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
