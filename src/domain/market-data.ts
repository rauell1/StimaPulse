import { z } from "zod";

export const MARKET_DATA_TYPES = [
  "tariff",
  "grid-emissions",
  "fuel-price",
  "outage-profile",
  "equipment-price",
  "tax",
  "finance",
] as const;

export const marketDataRecordSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(MARKET_DATA_TYPES),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  admin1: z.string().min(1).nullable(),
  utility: z.string().min(1).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  version: z.string().min(1),
  effectiveFrom: z.iso.date(),
  effectiveTo: z.iso.date().nullable(),
  sourceUrl: z.url(),
  sourceTitle: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  completeness: z.enum(["partial", "complete"]),
  reviewStatus: z.enum(["draft", "in-review", "approved", "rejected", "superseded"]),
  reviewedBy: z.string().min(1).nullable(),
  reviewedAt: z.iso.datetime().nullable(),
  notes: z.string().default(""),
}).superRefine((record, context) => {
  if (record.effectiveTo && record.effectiveTo < record.effectiveFrom) {
    context.addIssue({ code: "custom", path: ["effectiveTo"], message: "Effective end cannot precede start." });
  }
  if (record.reviewStatus === "approved") {
    if (record.completeness !== "complete") {
      context.addIssue({ code: "custom", path: ["completeness"], message: "Only complete records can be approved." });
    }
    if (!record.reviewedBy || !record.reviewedAt) {
      context.addIssue({ code: "custom", path: ["reviewedBy"], message: "Approved records require reviewer evidence." });
    }
  }
});

export type MarketDataRecord = z.infer<typeof marketDataRecordSchema>;

/** A resolved tariff rate that new simulations can adopt as a default. */
export interface ApprovedTariffRate {
  rateMajor: number;
  sourceTitle: string;
  sourceUrl: string;
  version: string;
  effectiveFrom: string;
}

/**
 * Interpret a tariff market-data record's `value` as a per-kWh rate in
 * major units ("32.5" or "KES 32.50" both parse to 32.5). Returns null
 * when the record does not carry a parseable rate, so callers fall back
 * to their own default instead of inventing a number.
 */
const AUDIT_ACTION_LABELS: Record<string, string> = {
  submit: "Submitted for review",
  approve: "Approved",
  reject: "Rejected",
  resubmit: "Resubmitted",
  create: "Created",
  update: "Updated",
  delete: "Deleted",
  request: "Requested",
  start: "Started",
  succeed: "Succeeded",
  fail: "Failed",
  cancel: "Cancelled",
};

/**
 * Human label for an audit event action, matched on its verb suffix so
 * every subject (market-data, fleet, finance, procurement, telemetry)
 * shares one vocabulary: "market-data.submit" and "fleet.create" both
 * label correctly. Unknown verbs fall back to the prettified verb.
 */
export function auditActionLabel(action: string): string {
  const verb = action.split(".").pop() ?? action;
  return AUDIT_ACTION_LABELS[verb] ?? verb.replace(/-/g, " ");
}

export function tariffRateMajorFromRecord(
  record: Pick<MarketDataRecord, "payload">,
): number | null {
  const value = record.payload?.value;
  if (typeof value !== "string") return null;
  const match = value.match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function submitMarketData(record: MarketDataRecord): MarketDataRecord {
  const parsed = marketDataRecordSchema.parse(record);
  if (parsed.reviewStatus !== "draft" && parsed.reviewStatus !== "rejected") {
    throw new Error("Only draft or rejected records can be submitted for review.");
  }
  return { ...parsed, reviewStatus: "in-review", reviewedBy: null, reviewedAt: null };
}

export function approveMarketData(
  record: MarketDataRecord,
  reviewerId: string,
  reviewedAt: string,
): MarketDataRecord {
  if (record.reviewStatus !== "in-review") throw new Error("Record is not awaiting review.");
  return marketDataRecordSchema.parse({
    ...record,
    reviewStatus: "approved",
    reviewedBy: reviewerId,
    reviewedAt,
  });
}

export function rejectMarketData(
  record: MarketDataRecord,
  reviewerId: string,
  reviewedAt: string,
): MarketDataRecord {
  if (record.reviewStatus !== "in-review") throw new Error("Record is not awaiting review.");
  return marketDataRecordSchema.parse({
    ...record,
    reviewStatus: "rejected",
    reviewedBy: reviewerId,
    reviewedAt,
  });
}

export function resolveActiveMarketData(
  records: MarketDataRecord[],
  onDate: string,
): MarketDataRecord | null {
  const active = records.filter((record) =>
    record.reviewStatus === "approved" &&
    record.effectiveFrom <= onDate &&
    (!record.effectiveTo || record.effectiveTo >= onDate));
  if (active.length > 1) throw new Error("Overlapping approved market-data records require resolution.");
  return active[0] ?? null;
}
