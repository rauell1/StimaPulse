import { z } from "zod";

const sourceEvidenceSchema = z.object({
  page: z.number().int().positive().nullable(),
  quote: z.string().trim().min(1).max(1_000),
}).strict();

export const supplierComponentSchema = z.object({
  sku: z.string().trim().min(1).max(120).nullable(),
  brand: z.string().trim().min(1).max(120).nullable(),
  category: z.enum(["inverter", "battery", "panel", "protection", "other"]),
  ratedPowerW: z.number().positive().max(10_000_000).nullable(),
  voltageV: z.number().positive().max(100_000).nullable(),
  unitPriceKES: z.number().nonnegative().max(1_000_000_000).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  effectiveDate: z.iso.date().nullable(),
  evidence: sourceEvidenceSchema,
}).strict();

export const supplierPriceListSchema = z.object({
  supplierName: z.string().trim().min(1).max(200).nullable(),
  effectiveDate: z.iso.date().nullable(),
  evidence: sourceEvidenceSchema,
  items: z.array(supplierComponentSchema).max(500),
  warnings: z.array(z.string().trim().min(1).max(500)).max(30),
}).strict();

export const kplcTariffCandidateSchema = z.object({
  tariffCode: z.string().trim().min(1).max(100).nullable(),
  customerClass: z.string().trim().min(1).max(200).nullable(),
  energyChargeKES: z.number().nonnegative().max(1_000_000).nullable(),
  demandChargeKES: z.number().nonnegative().max(1_000_000).nullable(),
  fuelCostAdjustment: z.number().nonnegative().max(1_000_000).nullable(),
  forexAdjustment: z.number().nonnegative().max(1_000_000).nullable(),
  effectiveFrom: z.iso.date().nullable(),
  effectiveTo: z.iso.date().nullable(),
  currency: z.literal("KES"),
  evidence: sourceEvidenceSchema,
  warnings: z.array(z.string().trim().min(1).max(500)).max(30),
}).strict().superRefine((tariff, context) => {
  if (tariff.effectiveFrom && tariff.effectiveTo && tariff.effectiveTo < tariff.effectiveFrom) {
    context.addIssue({ code: "custom", path: ["effectiveTo"], message: "Tariff end date precedes its start date." });
  }
});

function normalizedNumber(value: number) {
  return String(value).replaceAll(",", "");
}

function normalizedText(value: string) {
  return value.toLocaleLowerCase().replace(/[\W_]+/g, "");
}

function quoteContainsNumber(quote: string, value: number): boolean {
  const cleaned = quote.replaceAll(",", "");
  const escaped = normalizedNumber(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Match on numeric token boundaries so e.g. 120 cannot falsely match "120000"
  // while still matching printed trailing zeros like "12.50" for 12.5.
  const pattern = Number.isInteger(value)
    ? new RegExp(`(?<![\\d.])${escaped}(?:\\.0+)?(?![\\d.])`)
    : new RegExp(`(?<![\\d.])${escaped}0*(?![\\d.])`);
  return pattern.test(cleaned);
}

function evidenceContainsValues(value: unknown, path = "candidate"): string[] {
  if (Array.isArray(value)) return value.flatMap((item, index) => evidenceContainsValues(item, `${path}[${index}]`));
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const issues: string[] = [];
  const evidence = record.evidence;
  if (evidence && typeof evidence === "object" && !Array.isArray(evidence)) {
    const quote = (evidence as Record<string, unknown>).quote;
    if (typeof quote === "string") {
      for (const [key, candidate] of Object.entries(record)) {
        if (["evidence", "warnings", "category"].includes(key) || candidate === null) continue;
        if (typeof candidate === "number" && !quoteContainsNumber(quote, candidate)) {
          issues.push(`${path}.${key} is not present in its source quote.`);
        } else if (typeof candidate === "string" && !normalizedText(quote).includes(normalizedText(candidate))) {
          issues.push(`${path}.${key} is not present in its source quote.`);
        }
      }
    }
  }
  for (const [key, child] of Object.entries(record)) {
    if (key !== "evidence" && child && typeof child === "object") {
      issues.push(...evidenceContainsValues(child, `${path}.${key}`));
    }
  }
  return issues;
}

export function validateExtractionEvidence<T>(
  candidate: T,
  source: string | Array<{ page: number; text: string }>,
): T {
  const issues = evidenceContainsValues(candidate);
  if (issues.length > 0) throw new Error(issues[0]);
  const quotes: string[] = [];
  const pageQuotes: Array<{ page: number | null; quote: string }> = [];
  const collectQuotes = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(collectQuotes);
    } else if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      if (record.evidence && typeof record.evidence === "object" && !Array.isArray(record.evidence)) {
        const quote = (record.evidence as Record<string, unknown>).quote;
        const page = (record.evidence as Record<string, unknown>).page;
        if (typeof quote === "string") {
          quotes.push(quote);
          pageQuotes.push({ page: typeof page === "number" ? page : null, quote });
        }
      }
      Object.entries(record).forEach(([key, child]) => {
        if (key !== "evidence" && child && typeof child === "object") collectQuotes(child);
      });
    }
  };
  collectQuotes(candidate);
  const pageTexts = typeof source === "string" ? null : source;
  const sourceText = typeof source === "string" ? source : source.map((page) => page.text).join("\n");
  if (quotes.some((quote) => !sourceText.includes(quote))) {
    throw new Error("An extracted evidence quote does not match the source text.");
  }
  if (pageTexts && pageQuotes.some(({ page, quote }) =>
    page !== null && !pageTexts.some((sourcePage) => sourcePage.page === page && sourcePage.text.includes(quote))
  )) {
    throw new Error("An extracted evidence quote does not match its stated source page.");
  }
  return candidate;
}
