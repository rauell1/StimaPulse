import { z } from "zod";

export const rfqLineSchema = z.object({
  id: z.string().min(1),
  category: z.enum(["module", "inverter", "battery", "charger", "pump", "cable", "bos", "service"]),
  description: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.string().min(1),
  requiredSpecifications: z.record(z.string(), z.string()),
  approvedAlternatives: z.array(z.string()).default([]),
});

export const supplierQuoteSchema = z.object({
  id: z.string().uuid(),
  rfqId: z.string().uuid(),
  supplierId: z.string().min(1),
  currency: z.string().regex(/^[A-Z]{3}$/),
  validUntil: z.iso.date(),
  leadTimeDays: z.number().int().min(0),
  warrantyYears: z.number().min(0),
  sourcingOrigin: z.enum(["local-warehouse", "regional-distribution", "international-freight"]).default("local-warehouse"),
  lines: z.array(z.object({
    rfqLineId: z.string().min(1),
    offeredModel: z.string().min(1),
    quantity: z.number().positive(),
    unitPriceMinor: z.number().int().min(0),
    specifications: z.record(z.string(), z.string()),
    deviationNotes: z.string().default(""),
  })).min(1),
});


export type RfqLine = z.infer<typeof rfqLineSchema>;
export type SupplierQuote = z.infer<typeof supplierQuoteSchema>;
export type SupplierQuoteInput = z.input<typeof supplierQuoteSchema>;

export function normalizeQuote(
  quote: SupplierQuoteInput,
  rfqLines: RfqLine[],
  exchangeRateToEvaluationCurrency: number,
) {

  const parsed = supplierQuoteSchema.parse(quote);
  if (!Number.isFinite(exchangeRateToEvaluationCurrency) || exchangeRateToEvaluationCurrency <= 0) {
    throw new Error("A positive sourced exchange rate is required.");
  }
  const required = new Map(rfqLines.map((line) => [line.id, line]));
  const lines = parsed.lines.map((offered) => {
    const requested = required.get(offered.rfqLineId);
    if (!requested) throw new Error(`Quote contains unknown RFQ line ${offered.rfqLineId}.`);
    const deviations = Object.entries(requested.requiredSpecifications)
      .filter(([key, value]) => offered.specifications[key] !== value)
      .map(([key, value]) => `${key}: required ${value}, offered ${offered.specifications[key] ?? "missing"}`);
    return {
      ...offered,
      totalMinor: Math.round(offered.quantity * offered.unitPriceMinor * exchangeRateToEvaluationCurrency),
      compliant: deviations.length === 0,
      deviations,
    };
  });
  const quotedIds = new Set(lines.map((line) => line.rfqLineId));
  const missingLineIds = rfqLines.filter((line) => !quotedIds.has(line.id)).map((line) => line.id);
  return {
    quoteId: parsed.id,
    supplierId: parsed.supplierId,
    lines,
    missingLineIds,
    totalMinor: lines.reduce((sum, line) => sum + line.totalMinor, 0),
    technicallyCompliant: missingLineIds.length === 0 && lines.every((line) => line.compliant),
    leadTimeDays: parsed.leadTimeDays,
    warrantyYears: parsed.warrantyYears,
    sourcingOrigin: parsed.sourcingOrigin,
    recommendedBufferDays:
      parsed.sourcingOrigin === "local-warehouse"
        ? 3
        : Math.max(14, Math.round(parsed.leadTimeDays * 0.2)),
    supplyChainRiskLevel:
      parsed.sourcingOrigin === "local-warehouse" && parsed.leadTimeDays <= 7
        ? ("low" as const)
        : parsed.leadTimeDays <= 30
          ? ("moderate" as const)
          : ("elevated" as const),
  };
}


export function rankNormalizedQuotes<T extends { technicallyCompliant: boolean; totalMinor: number; leadTimeDays: number; warrantyYears: number }>(quotes: T[]): T[] {
  return [...quotes].sort((a, b) =>
    Number(b.technicallyCompliant) - Number(a.technicallyCompliant) ||
    a.totalMinor - b.totalMinor ||
    a.leadTimeDays - b.leadTimeDays ||
    b.warrantyYears - a.warrantyYears);
}
