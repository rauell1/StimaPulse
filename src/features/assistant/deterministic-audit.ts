import type { PreviewAssistantContext } from "./preview-context";

/**
 * Answers a question from the calculated design alone, without any AI model.
 *
 * Used when the AI service cannot respond: the person still gets the numbers
 * that matter for their question. Every figure is read from the supplied
 * design; nothing is estimated here. The text uses only `**bold**` and plain
 * lines, which is all the chat renderer understands.
 */

type Topic = "night" | "battery" | "money" | "summary";

const TOPIC_WORDS: Array<{ topic: Topic; words: string[] }> = [
  { topic: "money", words: ["payback", "pay back", "cost", "price", "worth", "saving", "save", "npv", "irr", "roi", "return", "invest", "afford", "lcoe", "money", "budget"] },
  { topic: "night", words: ["sunset", "night", "import", "dark", "evening", "grid"] },
  { topic: "battery", words: ["battery", "storage", "autonomy", "backup", "outage", "blackout"] },
];

function topicOf(question: string): Topic {
  const q = question.toLowerCase();
  for (const { topic, words } of TOPIC_WORDS) {
    if (words.some(word => q.includes(word))) return topic;
  }
  return "summary";
}

const whole = (value: number) => Math.round(value).toLocaleString("en-KE");
const CLOSING = "This summary was produced by the StimaPulse deterministic engineering engine from the calculated design, without an AI model.";

function moneyLines(preview: PreviewAssistantContext): string[] {
  const { currency, capexMajor, savingsYear1Major, simplePaybackYears, npvMajor, irrPct, lcoePerKwhMajor } = preview;
  if (!currency || capexMajor === undefined || savingsYear1Major === undefined) return [];
  const amount = (value: number) => `${currency} ${whole(value)}`;
  const lines = [
    `- **Estimated installed cost:** ${amount(capexMajor)}`,
    `- **Saving in year one:** ${amount(savingsYear1Major)}`,
    `- **Simple payback:** ${simplePaybackYears === null || simplePaybackYears === undefined ? "not reached within the analysis period" : `${simplePaybackYears.toFixed(1)} years`}`,
  ];
  if (npvMajor !== undefined) lines.push(`- **Lifetime value (NPV):** ${amount(npvMajor)}`);
  if (irrPct !== null && irrPct !== undefined) lines.push(`- **Return (IRR):** ${irrPct.toFixed(1)}%`);
  if (lcoePerKwhMajor !== null && lcoePerKwhMajor !== undefined) lines.push(`- **Cost per solar kWh (LCOE):** ${currency} ${lcoePerKwhMajor.toFixed(2)}`);
  return lines;
}

function moneyVerdict(preview: PreviewAssistantContext): string | null {
  const { savingsYear1Major, npvMajor, simplePaybackYears } = preview;
  if (savingsYear1Major === undefined || npvMajor === undefined) return null;
  if (savingsYear1Major <= 0) return "On these inputs the system does not reduce the yearly energy bill, so it does not pay for itself. Check the electricity price and the amount of power used during the day.";
  if (npvMajor < 0) return "The system saves money each year, but not enough to recover its cost at the chosen discount rate. A smaller battery or a larger daytime load usually improves this.";
  if (simplePaybackYears !== null && simplePaybackYears !== undefined) return `The system recovers its cost in about ${simplePaybackYears.toFixed(1)} years and adds value over its life.`;
  return "The system adds value over its life on these inputs.";
}

export function generateDeterministicAssistantReply(
  question: string,
  preview?: PreviewAssistantContext | null,
): string {
  if (!preview) {
    return [
      "**StimaPulse engineering summary**",
      "",
      "No specific calculation run or studio preview was supplied with this question. To get exact figures, open a project in the Design studio or select a saved calculation run.",
      "",
      "A solar and battery system serves the site in this order:",
      "1. Solar generation powers real-time daytime site demand first.",
      "2. Spare daytime solar charges the battery until it is full.",
      "3. Anything left is exported to the grid where export is allowed, or curtailed by the inverter where it is not.",
      "4. At night or during an outage the battery supplies the essential circuits down to its minimum state of charge.",
      "",
      CLOSING,
    ].join("\n");
  }

  const {
    pvKwp, inverterKw, batteryKwh, solarKwh, demandKwh, gridImportKwh, batteryThroughputKwh,
    renewablePct, selfConsumptionPct, curtailedKwh, unservedKwh, warnings,
  } = preview;
  const topic = topicOf(question);
  const lines: string[] = [];

  if (topic === "money") {
    const figures = moneyLines(preview);
    lines.push("**Cost, savings and payback**", "");
    if (figures.length === 0) {
      lines.push("The financial results are not part of this preview yet. Open the Results stage to see cost, savings and payback.");
    } else {
      const verdict = moneyVerdict(preview);
      if (verdict) lines.push(verdict, "");
      lines.push(...figures);
    }
    lines.push("");
  } else if (topic === "night") {
    lines.push("**Nighttime Energy Import and grid use**", "");
    lines.push("Solar output falls to zero after sunset, so evening and night demand is served like this:");
    if (batteryKwh > 0) {
      lines.push(`- **Battery first:** the ${batteryKwh.toFixed(1)} kWh battery bank discharges until it reaches its minimum state of charge.`);
      lines.push(`- **Then the grid:** once the battery is empty, or when the load is larger than the inverter can deliver, the rest is imported. Modelled grid import is ${whole(gridImportKwh)} kWh/yr.`);
    } else {
      lines.push(`- **No storage:** this design has no battery, so all night demand is imported from the grid (${whole(gridImportKwh)} kWh/yr).`);
    }
    lines.push("");
  } else if (topic === "battery") {
    lines.push("**Battery storage**", "");
    if (batteryKwh > 0) {
      lines.push(`This design has a **${batteryKwh.toFixed(1)} kWh** battery bank on a **${inverterKw.toFixed(1)} kW** inverter.`);
      lines.push(`- Energy passing through the battery: **${whole(batteryThroughputKwh)} kWh/yr**.`);
      lines.push(`- Demand that could not be served: **${unservedKwh.toFixed(1)} kWh/yr** (${unservedKwh === 0 ? "all demand was served" : "some demand went unserved"}).`);
    } else {
      lines.push("This design has **no battery**. Spare daytime solar is used on site or curtailed, and night demand is imported from the grid.");
    }
    lines.push("");
  } else {
    lines.push("**StimaPulse system summary**", "");
  }

  lines.push("**Sizing and energy for the year**");
  lines.push(`- **Solar array:** ${pvKwp.toFixed(1)} kWp${preview.panelCount ? ` (${preview.panelCount} panels)` : ""}`);
  lines.push(`- **Inverter:** ${inverterKw.toFixed(1)} kW${inverterKw > 0 ? ` (DC/AC ratio ${(pvKwp / inverterKw).toFixed(2)})` : ""}`);
  lines.push(`- **Battery:** ${batteryKwh > 0 ? `${batteryKwh.toFixed(1)} kWh` : "none"}`);
  lines.push(`- **Solar generated:** ${whole(solarKwh)} kWh/yr`);
  lines.push(`- **Site demand:** ${whole(demandKwh)} kWh/yr`);
  if (renewablePct !== null) lines.push(`- **Power from solar:** ${renewablePct.toFixed(1)}% of total consumption`);
  if (selfConsumptionPct !== null) lines.push(`- **Solar used on site:** ${selfConsumptionPct.toFixed(1)}%`);
  if (curtailedKwh > 0) lines.push(`- **Solar curtailed:** ${whole(curtailedKwh)} kWh/yr, spare solar with nowhere to go`);
  if (topic !== "money") {
    const figures = moneyLines(preview);
    if (figures.length > 0) lines.push("", "**Money**", ...figures);
  }

  if (warnings.length > 0) {
    lines.push("", "**Checks and cautions**");
    for (const warning of warnings) lines.push(`- ${warning}`);
  }

  lines.push("", CLOSING);
  return lines.join("\n");
}
