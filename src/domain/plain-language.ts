import type { DesignAssessment, DesignDimensionId } from "./design-assessment";
import type { FinancialSummary } from "./schema";
import { tornadoBars, type SensitivityParameterId, type SensitivityResult } from "./sensitivity";

/**
 * One-sentence answers for people who are not energy engineers. The Studio
 * and the proposal both use these, so the same result is always described
 * in the same words. Numbers come from the saved or simulated values only.
 */

export type VerdictTone = "good" | "fair" | "poor" | "unknown";

export interface Verdict {
  tone: VerdictTone;
  headline: string;
  detail: string;
}

/** Whether the system is worth buying, from the project finance. */
export function investmentVerdict(financial: FinancialSummary, money: (minor: number) => string): Verdict {
  if (financial.baselineCostDayMinor <= 0) {
    return { tone: "unknown", headline: "Add the electricity price to see savings", detail: "Without today's price for power there is nothing to compare the system against." };
  }
  const payback = financial.simplePaybackYears;
  const saving = money(financial.savingsYear1Minor);
  if (financial.savingsYear1Minor <= 0) {
    return { tone: "poor", headline: "Not worth it at today's prices", detail: "The system would cost more to run than the power it replaces." };
  }
  if (financial.npvMinor >= 0 && payback !== null && payback <= 7) {
    return { tone: "good", headline: `A strong investment: pays for itself in ${payback.toFixed(1)} years`, detail: `It saves about ${saving} in the first year and ${money(financial.npvMinor)} more than it costs over its life, in today's money.` };
  }
  if (financial.npvMinor >= 0) {
    return { tone: "fair", headline: payback === null ? "Pays for itself over its life" : `Pays for itself in ${payback.toFixed(1)} years`, detail: `It saves about ${saving} in the first year. The return is positive but slow, so check the price and financing assumptions.` };
  }
  return { tone: "poor", headline: payback === null ? "Does not pay back within the analysis period" : `Slow to pay back: ${payback.toFixed(1)} years`, detail: `It saves about ${saving} in the first year, but over its life it costs ${money(-financial.npvMinor)} more than it saves, in today's money. A smaller system, a lower price or cheaper finance would help.` };
}

const DIMENSION_PLAIN: Record<DesignDimensionId, { strength: string; concern: string }> = {
  "reliability": { strength: "keeps the power on", concern: "some demand goes unserved" },
  "curtailment": { strength: "uses nearly all the solar it makes", concern: "a lot of solar power is wasted" },
  "renewable-fraction": { strength: "runs mostly on solar", concern: "most power still comes from the grid or generator" },
  "cost-efficiency": { strength: "costs less than today's supply", concern: "costs about as much as, or more than, today's supply" },
  "battery-utilization": { strength: "puts the battery to work most days", concern: "the battery is rarely used" },
  "generator-efficiency": { strength: "runs the generator efficiently, if at all", concern: "the generator runs lightly loaded" },
};

/** The grade in one or two sentences: what the design does well, and what needs a look. */
export function assessmentSummary(assessment: DesignAssessment): string {
  const scored = assessment.dimensions.filter(item => item.score !== null);
  const strengths = scored.filter(item => item.score! >= 70).map(item => DIMENSION_PLAIN[item.id].strength);
  const concerns = scored.filter(item => item.score! < 55).sort((a, b) => a.score! - b.score!).map(item => DIMENSION_PLAIN[item.id].concern);
  const parts = [`Design grade ${assessment.grade} (${assessment.score} out of 100).`];
  if (strengths.length) parts.push(`It ${joinList(strengths)}.`);
  parts.push(concerns.length ? `Worth a look: ${joinList(concerns)}.` : "Nothing needs attention.");
  return parts.join(" ");
}

const PARAMETER_PLAIN: Record<SensitivityParameterId, string> = {
  "discount-rate": "the cost of money (discount rate)",
  "battery-cost": "battery prices",
  "pv-cost": "solar panel prices",
  "solar-resource": "how sunny the year is",
  "electricity-tariff": "the electricity price",
  "diesel-price": "the diesel price",
};

/** Which assumptions the savings depend on most, and whether the project stays worthwhile. */
export function sensitivitySummary(result: SensitivityResult, money: (minor: number) => string): string {
  const bars = tornadoBars(result, "npv");
  if (bars.length === 0) return "No sensitivity cases were calculated for this design.";
  const top = bars.slice(0, 2).map(bar => PARAMETER_PLAIN[bar.id]);
  const lowest = Math.min(...bars.map(bar => bar.low));
  const lead = `Savings depend most on ${joinList(top)}.`;
  if (result.base.npvMinor >= 0 && lowest >= 0) return `${lead} The project stays worthwhile in every case tested.`;
  if (result.base.npvMinor >= 0) {
    const risky = bars.filter(bar => bar.low < 0).map(bar => PARAMETER_PLAIN[bar.id]);
    return `${lead} It could lose money if ${joinList(risky)} ${risky.length > 1 ? "move" : "moves"} against it (worst case ${money(lowest)}).`;
  }
  return `${lead} At today's assumptions it costs more than it saves; the best case tested is ${money(Math.max(...bars.map(bar => bar.high)))}.`;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
