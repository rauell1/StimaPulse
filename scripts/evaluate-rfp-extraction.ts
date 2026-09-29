/**
 * Field-by-field acceptance comparison of an extraction JSON against the corrected
 * Aga Khan RFP candidate. Usage: npx tsx scripts/evaluate-rfp-extraction.ts <extraction.json>
 * Exit code 0 only when every checked field matches and no material topic is missing.
 * Read the JSON from a private location; never commit customer extraction output.
 */
import { readFileSync } from "node:fs";
import { CORRECTED_CANDIDATE, CORRECTED_PAGES, missingMaterialTopics } from "../src/lib/ai/fixtures/aga-khan-rfp";

const file = process.argv[2];
if (!file) { console.error("Usage: npx tsx scripts/evaluate-rfp-extraction.ts <extraction.json>"); process.exit(2); }
const actual = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
const fields = ["energyDemandKwhPerDay", "solarTargetCapacityKw", "existingSolarCapacityKw", "proposedSolarExpansionKw",
  "batteryTargetCapacityKwh", "batteryCapacityStatus", "inverterCapacityKw", "evChargerCount", "evChargerPowerKw",
  "evChargerPowerQualifier", "requiredCompletionDate", "currency"] as const;
let failures = 0;
console.log("field | expected | actual | result");
for (const field of fields) {
  const expected = (CORRECTED_CANDIDATE as Record<string, unknown>)[field] ?? null;
  const value = actual[field] ?? null;
  const ok = JSON.stringify(expected) === JSON.stringify(value);
  if (!ok) failures++;
  console.log(`${field} | ${JSON.stringify(expected)} | ${JSON.stringify(value)} | ${ok ? "PASS" : "FAIL"}`);
}
const bid = String(actual.bidSubmissionDate ?? "");
const bidOk = /2026-09-07|7 September 2026/.test(bid) && /17:00/.test(bid);
if (!bidOk) failures++;
console.log(`bidSubmissionDate (date+time) | 2026-09-07 17:00 EAT | ${JSON.stringify(bid)} | ${bidOk ? "PASS" : "FAIL"}`);
const evidence = Array.isArray(actual.sourceEvidence) ? actual.sourceEvidence as { field: string; page: number | null }[] : [];
for (const [field, page] of Object.entries(CORRECTED_PAGES)) {
  const cited = evidence.find(item => item.field === field)?.page ?? null;
  const ok = cited === page; if (!ok) failures++;
  console.log(`evidence page ${field} | ${page} | ${cited} | ${ok ? "PASS" : "FAIL"}`);
}
const missing = missingMaterialTopics(actual);
if (missing.length) failures++;
console.log(`material topics | none missing | ${missing.join(", ") || "none"} | ${missing.length ? "FAIL" : "PASS"}`);
const questions = Array.isArray(actual.openQuestions) ? actual.openQuestions.length : 0;
if (!questions) failures++;
console.log(`open questions | >= 1 | ${questions} | ${questions ? "PASS" : "FAIL"}`);
console.log(failures ? `NOT ACCEPTED: ${failures} check(s) failed` : "ACCEPTED");
process.exit(failures ? 1 : 0);
