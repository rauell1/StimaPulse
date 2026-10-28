import type { RunRecord } from "@/features/workspace/run-queries";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";

/** Template inputs, matching services/video-templates/proposal-v1/src/variables.json. */
export interface ProposalVideoVariables {
  customerName: string;
  siteName: string;
  currency: string;
  monthlyKwh: number;
  monthlyBill: number;
  pvKwp: number;
  panelCount: number;
  batteryKwh: number;
  inverterKw: number;
  upfrontCost: number;
  year1Savings: number;
  paybackYears: number;
  paybackText: string;
  tariffSource: string;
  tariffDate: string;
  runDate: string;
  contactName: string;
  contactDetail: string;
  proposalRef: string;
}

export type VideoReadiness =
  | { ready: true }
  | { ready: false; reason: string };

const DAYS_PER_MONTH = 365 / 12;

/** Why a run cannot become a video yet, in words for the person who pressed the button. */
export function videoReadiness(run: Pick<RunRecord, "status" | "authority" | "outputs">): VideoReadiness {
  if (run.status !== "succeeded" || !run.outputs) return { ready: false, reason: "Calculate results before creating a video." };
  if (run.authority !== "authoritative") return { ready: false, reason: "Calculate the saved option before creating a video. Quick estimates are not used in videos." };
  if (run.outputs.financial.baselineCostDayMinor === 0) return { ready: false, reason: "Add electricity prices and calculate again before creating a video." };
  return { ready: true };
}

/** Short reference shown at the end of the video; the full run id stays private. */
export function proposalReference(runId: string): string {
  return `SP-${runId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

const trim = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);
const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * Builds the only data that leaves StimaPulse for a render: headline figures
 * already shown on the proposal, the customer's and sender's names, and one
 * contact detail. Amounts become whole currency units.
 */
export function buildProposalVideoVariables(
  run: RunRecord,
  people: { customerName: string | null; senderName: string; senderContact: string },
): ProposalVideoVariables {
  const outputs = run.outputs;
  if (!outputs) throw new Error("A succeeded run is required");
  const { inputs } = run;
  const exponent = SUPPORTED_MARKETS.find((market) => market.currency === inputs.site.currency)?.minorUnitExponent ?? 2;
  const major = (minor: number) => Math.round(minor / 10 ** exponent);
  const date = (value: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: run.timezone || "UTC" }).format(value);
  const payback = outputs.financial.simplePaybackYears;
  return {
    customerName: trim(people.customerName?.trim() || run.siteName, 60),
    siteName: trim(people.customerName?.trim() ? run.siteName : run.scenarioName, 80),
    currency: inputs.site.currency,
    monthlyKwh: Math.round(outputs.dispatch.loadKwhDay * DAYS_PER_MONTH),
    monthlyBill: major(outputs.financial.baselineCostDayMinor * DAYS_PER_MONTH),
    pvKwp: round1(inputs.pv.dcKwp),
    panelCount: inputs.engineeringSizing?.pv.panelCount ?? 0,
    batteryKwh: round1(inputs.battery.usableKwh),
    inverterKw: round1(inputs.inverter.acKw),
    upfrontCost: major(inputs.financial.capexMinor),
    year1Savings: major(outputs.financial.savingsYear1Minor),
    paybackYears: payback === null ? 0 : round1(payback),
    paybackText: payback === null ? `More than ${inputs.financial.analysisYears} years` : "",
    tariffSource: trim(inputs.tariff.source, 80),
    tariffDate: trim(inputs.tariff.version, 40),
    runDate: date(run.completedAt ?? run.createdAt),
    contactName: trim(people.senderName, 60),
    contactDetail: trim(people.senderContact, 60),
    proposalRef: proposalReference(run.id),
  };
}
