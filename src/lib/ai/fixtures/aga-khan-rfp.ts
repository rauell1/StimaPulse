/**
 * Regression fixture for the Aga Khan Academy Mombasa EV-charging RFP.
 *
 * The page text below is PARAPHRASED from the page-cited facts already recorded in
 * docs/RFP_ACCURACY_REVIEW.md. It is not the customer's verbatim document and was
 * not produced by sending the document to any provider. Source asset
 * 290133e9-48b3-4eae-a67d-1638b310652d, SHA-256
 * 50b6cbece02872ed22d693f8ba40f3fdbd93f81349267d49342bd26fee6962bf.
 */
import type { SourcePage } from "../document-facts";

export const AGA_KHAN_PAGES: SourcePage[] = [
  { num: 4, text: "A mandatory site visit is scheduled for 14 August 2026." },
  { num: 5, text: "The facility has an average consumption of 2,523 kWh/day. An existing 240 kWp solar PV system is installed. A proposed additional 100 kWp PV expansion is planned. A proposed 430 kWh lithium-ion AC-coupled BESS is planned. Supply is 415 V three-phase four-wire, with four existing 50 kW grid-tied inverters." },
  { num: 6, text: "Two charging points are required, each rated at least 120 kW continuous output." },
  { num: 7, text: "Connectors: CCS2 minimum, GB/T or approved equivalent where required. Protocol: OCPP 1.6J or later. Enclosures IP55 and IK10 with coastal marine corrosion protection. Smart load management with dynamic power allocation and alarms." },
  { num: 9, text: "Monitoring shall archive records at intervals no longer than 15 minutes." },
  { num: 13, text: "Warranty of at least five years. Respond within 24 hours and restore or replace within 72 hours where replacement is required. Spare parts shall remain available for ten years. The bidder shall propose an implementation and completion programme." },
  { num: 14, text: "The financial bid shall be in USD including all associated costs and taxes. Submit a signed electronic proposal and notice of intent to the stated support email." },
  { num: 16, text: "The proposal shall be submitted no later than 7 September 2026 at 17:00 EAT. Evaluation weighting is 70% technical and 30% financial." },
];
export const AGA_KHAN_SOURCE = AGA_KHAN_PAGES.map(page => page.text).join("\n");

const lists = { technicalRequirements: [], commercialRequirements: [], deliverables: [], constraints: [], datesAndDeadlines: [], contacts: [], openQuestions: [] };

/** Reproduces the documented historical failures of the saved extraction. */
export const HISTORICAL_FAILED_OUTPUT = {
  projectSummary: "EV charging infrastructure with existing solar and battery system at Aga Khan Academy Mombasa.",
  siteName: "Aga Khan Academy Mombasa", energyDemandKwhPerDay: 2523,
  solarTargetCapacityKw: 340, batteryTargetCapacityKwh: 430, batteryCapacityStatus: "existing" as const,
  evChargerCount: 2, evChargerPowerKw: 120, currency: "USD",
  requiredCompletionDate: "2026-09-07", bidSubmissionDate: "2026-09-07",
  completionDateSourceQuote: "The proposal shall be submitted no later than 7 September 2026 at 17:00 EAT.",
  ...lists,
  technicalRequirements: ["CCS2 connectors", "OCPP 1.6J"],
  evidence: [
    { field: "energyDemandKwhPerDay", quote: "The facility has an average consumption of 2,523 kWh/day." },
    { field: "batteryTargetCapacityKwh", quote: "A proposed 430 kWh lithium-ion AC-coupled BESS is planned." },
    { field: "evChargerCount", quote: "Two charging points are required, each rated at least 120 kW continuous output." },
    { field: "evChargerPowerKw", quote: "Two charging points are required, each rated at least 120 kW continuous output." },
  ],
};

/** Separately identified corrected candidate: what a source-grounded extraction must contain. */
export const CORRECTED_CANDIDATE = {
  projectSummary: "Supply and install two EV charging points at Aga Khan Academy Mombasa, integrated with an existing 240 kWp PV system, a proposed 100 kWp PV expansion and a proposed 430 kWh BESS.",
  siteName: "Aga Khan Academy Mombasa", clientName: "AKES Kenya", countryCode: "KE", currency: "USD",
  energyDemandKwhPerDay: 2523, solarTargetCapacityKw: null,
  existingSolarCapacityKw: 240, proposedSolarExpansionKw: 100,
  batteryTargetCapacityKwh: 430, batteryCapacityStatus: "proposed" as const,
  inverterCapacityKw: null, existingInverterCapacityKw: null,
  evChargerCount: 2, evChargerPowerKw: 120, evChargerPowerQualifier: "minimum" as const,
  requiredCompletionDate: null, completionDateSourceQuote: null, bidSubmissionDate: "2026-09-07 17:00 EAT",
  technicalRequirements: [
    "At least 120 kW continuous output per charging point",
    "CCS2 minimum; GB/T or approved equivalent where required",
    "OCPP 1.6J or later",
    "IP55 and IK10 enclosures with coastal/marine corrosion protection",
    "415 V three-phase four-wire supply; four existing 50 kW grid-tied inverters",
    "Smart load management, dynamic power allocation and alarms",
    "Monitoring records archived at intervals no longer than 15 minutes",
  ],
  commercialRequirements: [
    "Financial bid in USD including all associated costs and taxes",
    "Warranty at least five years",
    "Respond within 24 hours; restore or replace within 72 hours where replacement is required",
    "Spare parts available for ten years",
    "Evaluation 70% technical, 30% financial",
    "Signed electronic proposal and notice of intent to the stated support email",
  ],
  deliverables: ["Designs", "Bill of quantities", "Equipment supply and installation", "Protection and balance of system", "Testing and commissioning", "As-built drawings", "Manuals and certificates", "Training and handover"],
  constraints: ["Existing 415 V three-phase four-wire supply and four existing 50 kW grid-tied inverters; no new inverter rating is specified", "Coastal/marine environment"],
  contacts: ["Endustrial Support (submission email as stated on pages 14 and 16)"],
  datesAndDeadlines: ["Site visit 14 August 2026", "Proposal submission deadline 7 September 2026 17:00 EAT (not a completion date)"],
  openQuestions: [
    "Works completion date: bidder proposes the programme; none fixed by the source",
    "Total PV design scope: existing 240 kWp and proposed 100 kWp are stated separately",
    "Verified transformer capacity", "Fleet charging schedules", "Site survey results", "Selected charging topology",
  ],
  evidence: [
    { field: "energyDemandKwhPerDay", quote: "The facility has an average consumption of 2,523 kWh/day." },
    { field: "existingSolarCapacityKw", quote: "An existing 240 kWp solar PV system is installed." },
    { field: "proposedSolarExpansionKw", quote: "A proposed additional 100 kWp PV expansion is planned." },
    { field: "batteryTargetCapacityKwh", quote: "A proposed 430 kWh lithium-ion AC-coupled BESS is planned." },
    { field: "evChargerCount", quote: "Two charging points are required, each rated at least 120 kW continuous output." },
    { field: "evChargerPowerKw", quote: "Two charging points are required, each rated at least 120 kW continuous output." },
  ],
};

/** Page each corrected numeric value is cited from. */
export const CORRECTED_PAGES = { energyDemandKwhPerDay: 5, existingSolarCapacityKw: 5, proposedSolarExpansionKw: 5, batteryTargetCapacityKwh: 5, evChargerCount: 6, evChargerPowerKw: 6 };

/** Material requirement topics a live extraction must mention (case-insensitive patterns). */
export const MATERIAL_TOPICS: Record<string, RegExp> = {
  connectors: /ccs2/i, gbt: /gb\/?t/i, protocol: /ocpp\s*1\.6j?.*(later|or above|\+)|later.*ocpp/i,
  ingress: /ip55/i, impact: /ik10/i, corrosion: /corros|marine|coastal/i,
  monitoring: /15[- ]?min/i, loadManagement: /load management|dynamic/i, grid: /415\s*v/i,
  warranty: /(five|5)[- ]year/i, response: /24\s*h/i, restoration: /72\s*h/i, spares: /(ten|10)[- ]year/i,
  evaluation: /70\s*%/i, currency: /usd/i, commissioning: /commission/i, training: /training|handover/i,
};

/** Returns the material topics absent from every list field of an extraction. */
export function missingMaterialTopics(extraction: Record<string, unknown>) {
  const text = ["technicalRequirements", "commercialRequirements", "deliverables", "constraints", "datesAndDeadlines", "projectSummary"]
    .flatMap(key => extraction[key] ?? []).join(" \n ");
  return Object.entries(MATERIAL_TOPICS).filter(([, pattern]) => !pattern.test(text)).map(([topic]) => topic);
}
