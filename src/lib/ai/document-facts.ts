import type { z } from "zod";
import type { documentSchema } from "./document-schema";

type Extraction = z.infer<typeof documentSchema>;
export type SourcePage = { num: number; text: string };
export type SourceEvidence = { field: string; quote: string; page: number | null };

/** Numeric values that drive sizing or pricing; each must be backed by a verbatim quote. */
export const EVIDENCED_FIELDS = {
  energyDemandKwhPerDay: "daily energy demand",
  peakLoadKw: "peak load",
  essentialLoadKw: "essential load",
  backupHours: "backup duration",
  utilityTariffRate: "utility tariff",
  solarTargetCapacityKw: "total solar target",
  existingSolarCapacityKw: "existing solar capacity",
  proposedSolarExpansionKw: "proposed solar expansion",
  batteryTargetCapacityKwh: "battery capacity",
  batteryPowerKw: "battery power",
  inverterCapacityKw: "new inverter capacity",
  existingInverterCapacityKw: "existing inverter capacity",
  evChargerCount: "EV charger count",
  evChargerPowerKw: "EV charger power",
  budget: "budget",
} as const satisfies Partial<Record<keyof Extraction, string>>;

const normalize = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();

/** True when the quote states the number (allowing thousands separators and trailing zeros). */
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export function quoteStatesNumber(quote: string, value: number) {
  const numbers = quote.replace(/(\d),(?=\d{3}\b)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? [];
  if (numbers.some(token => Math.abs(Number(token) - value) < 1e-9)) return true;
  // Counts are often written in words ("two charging points").
  const word = Number.isInteger(value) ? NUMBER_WORDS[value] : undefined;
  return Boolean(word && new RegExp(`\\b${word}\\b`, "i").test(quote));
}

/**
 * Enforces source grounding on a model extraction:
 * - a completion date needs completion-context evidence and is never a proposal deadline;
 * - every numeric value needs a verbatim quote, found in the source, that states it;
 * - unverifiable values are withheld and turned into open questions, never silently kept.
 */
export function validateDocumentFacts(input: Extraction, source: string, pages: SourcePage[] = []) {
  const { evidence = [], ...rest } = input;
  const result: Omit<Extraction, "evidence"> & { sourceEvidence: SourceEvidence[] } = { ...rest, openQuestions: [...input.openQuestions], sourceEvidence: [] };
  const normalizedSource = normalize(source);
  const normalizedPages = pages.map(page => ({ num: page.num, text: normalize(page.text) }));
  const quote = normalize(input.completionDateSourceQuote ?? "");
  if (input.requiredCompletionDate && (
    !quote || !normalizedSource.includes(quote)
    || !/\b(completion|commissioning|handover|delivery|complete(?:d)?)\b/.test(quote)
    || /\b(bid|proposal|tender|submission|site visit)\b/.test(quote)
    || input.requiredCompletionDate === input.bidSubmissionDate
  )) {
    result.requiredCompletionDate = null;
    result.completionDateSourceQuote = null;
    result.openQuestions.push("Confirm the works completion date; the extracted date lacks an unambiguous completion-date source.");
  }

  for (const [field, label] of Object.entries(EVIDENCED_FIELDS) as [keyof typeof EVIDENCED_FIELDS, string][]) {
    const value = input[field];
    if (value == null) continue;
    const support = evidence.find(item => item.field === field && item.quote.trim().length >= 8
      && normalizedSource.includes(normalize(item.quote)) && quoteStatesNumber(item.quote, value));
    if (support) {
      const page = normalizedPages.find(candidate => candidate.text.includes(normalize(support.quote)))?.num ?? null;
      result.sourceEvidence.push({ field, quote: support.quote.replace(/\s+/g, " ").trim(), page });
    } else {
      result[field] = null;
      result.openQuestions.push(`Confirm the ${label}: the extracted value ${value} was withheld because no verbatim source quote stating it was found.`);
    }
  }

  if (result.evChargerPowerKw != null && !result.evChargerPowerQualifier) result.evChargerPowerQualifier = "unspecified";
  // Status must agree with its own evidence: a "proposed" battery is not "existing", and vice versa.
  const batteryQuote = normalize(result.sourceEvidence.find(item => item.field === "batteryTargetCapacityKwh")?.quote ?? "");
  const saysPlanned = /\b(proposed|planned|new|future|to be (?:installed|supplied|provided))\b/.test(batteryQuote);
  const saysExisting = /\b(existing|installed|current)\b/.test(batteryQuote) && !saysPlanned;
  const contradiction = (result.batteryCapacityStatus === "existing" && saysPlanned) || (["proposed", "required"].includes(result.batteryCapacityStatus ?? "") && saysExisting);
  if (contradiction) {
    result.openQuestions.push(`The extracted battery status "${result.batteryCapacityStatus}" contradicts its source quote; confirm whether the battery is existing or planned.`);
    result.batteryCapacityStatus = "unspecified";
  }
  if (result.batteryTargetCapacityKwh != null && !contradiction && (!result.batteryCapacityStatus || result.batteryCapacityStatus === "unspecified")) {
    result.batteryCapacityStatus = "unspecified";
    result.openQuestions.push(`Confirm whether the ${result.batteryTargetCapacityKwh} kWh battery is existing, planned by the owner, or to be supplied.`);
  }
  if (result.solarTargetCapacityKw == null && result.existingSolarCapacityKw != null && result.proposedSolarExpansionKw != null) {
    result.openQuestions.push("Confirm the total PV design scope; the document states existing and proposed capacity separately and no total target was taken as fact.");
  }
  return result;
}
