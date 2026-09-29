import { expect, it } from "vitest";
import { documentSchema } from "./document-schema";
import { validateDocumentFacts } from "./document-facts";
import { AGA_KHAN_PAGES, AGA_KHAN_SOURCE, CORRECTED_CANDIDATE, CORRECTED_PAGES, HISTORICAL_FAILED_OUTPUT, missingMaterialTopics } from "./fixtures/aga-khan-rfp";

// Guards applied to a reproduction of the historical failures. This proves the
// server-side guards; it does not prove the live model now extracts correctly.
const historical = validateDocumentFacts(documentSchema.parse(HISTORICAL_FAILED_OUTPUT), AGA_KHAN_SOURCE, AGA_KHAN_PAGES);

it("never presents the bid deadline as the completion date", () => {
  expect(historical.requiredCompletionDate).toBeNull();
  expect(historical.openQuestions.join(" ")).toMatch(/completion date/);
});

it("withholds the unsupported 340 kWp total derived from existing plus proposed PV", () => {
  expect(historical.solarTargetCapacityKw).toBeNull();
  expect(historical.openQuestions.join(" ")).toMatch(/total solar target: the extracted value 340 was withheld/);
});

it("refuses to call the proposed 430 kWh battery existing when its own evidence says proposed", () => {
  expect(historical.batteryTargetCapacityKwh).toBe(430);
  expect(historical.batteryCapacityStatus).toBe("unspecified");
  expect(historical.openQuestions.join(" ")).toMatch(/contradicts its source quote/);
});

it("does not upgrade a minimum charger rating into an exact one", () => {
  expect(historical.evChargerPowerKw).toBe(120);
  expect(historical.evChargerPowerQualifier).toBe("unspecified");
});

it("detects the material requirements the historical extraction omitted", () => {
  expect(missingMaterialTopics(historical)).toEqual(expect.arrayContaining(["ingress", "impact", "corrosion", "monitoring", "warranty", "response", "restoration", "spares", "evaluation", "training"]));
});

it("accepts the separately identified corrected candidate with page-cited evidence and no invented values", () => {
  const corrected = validateDocumentFacts(documentSchema.parse(CORRECTED_CANDIDATE), AGA_KHAN_SOURCE, AGA_KHAN_PAGES);
  expect(corrected).toMatchObject({
    existingSolarCapacityKw: 240, proposedSolarExpansionKw: 100, solarTargetCapacityKw: null,
    batteryTargetCapacityKwh: 430, batteryCapacityStatus: "proposed",
    evChargerCount: 2, evChargerPowerKw: 120, evChargerPowerQualifier: "minimum",
    requiredCompletionDate: null, bidSubmissionDate: "2026-09-07 17:00 EAT", energyDemandKwhPerDay: 2523,
  });
  expect(Object.fromEntries(corrected.sourceEvidence.map(item => [item.field, item.page]))).toEqual(CORRECTED_PAGES);
  expect(missingMaterialTopics(corrected)).toEqual([]);
  expect(corrected.openQuestions.join(" ")).toMatch(/Total PV design scope/);
});

it("withholds numbers backed by quotes that are absent from the source or do not state the value", () => {
  const forged = validateDocumentFacts(documentSchema.parse({ ...CORRECTED_CANDIDATE, evidence: [
    { field: "existingSolarCapacityKw", quote: "An existing 240 kWp solar PV system is installed on the roof." },
    { field: "proposedSolarExpansionKw", quote: "An existing 240 kWp solar PV system is installed." },
  ] }), AGA_KHAN_SOURCE, AGA_KHAN_PAGES);
  expect(forged.existingSolarCapacityKw).toBeNull();
  expect(forged.proposedSolarExpansionKw).toBeNull();
});

it("recognises small counts written in words but not unrelated numbers", async () => {
  const { quoteStatesNumber } = await import("./document-facts");
  expect(quoteStatesNumber("Two charging points are required", 2)).toBe(true);
  expect(quoteStatesNumber("Average consumption of 2,523 kWh/day", 2523)).toBe(true);
  expect(quoteStatesNumber("Existing 240 kWp and 100 kWp", 340)).toBe(false);
  expect(quoteStatesNumber("Network of twenty sites", 2)).toBe(false);
});
