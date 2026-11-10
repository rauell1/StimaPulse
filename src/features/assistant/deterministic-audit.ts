import type { PreviewAssistantContext } from "./assistant-chat";

export function generateDeterministicAssistantReply(
  question: string,
  preview?: PreviewAssistantContext | null,
): string {
  const q = question.toLowerCase();

  if (!preview) {
    return [
      "StimaPulse Deterministic Engineering Summary:",
      "",
      "No specific calculation run or studio preview was supplied with this question. To get exact numerical performance figures, open a project in the Design Studio or select a saved calculation run.",
      "",
      "For solar PV and battery microgrids in Kenya, system dispatch follows a strict priority hierarchy:",
      "1. Solar generation powers real-time daytime site demand first.",
      "2. Excess daytime solar charges the battery storage bank up to maximum capacity.",
      "3. Any surplus beyond battery capacity is either exported to the KPLC grid (if net-metering is enabled) or curtailed by inverter zero-export protection.",
      "4. At night or during grid outages, battery storage discharges to supply essential circuits until minimum Depth-of-Discharge.",
      "",
      "*Note: This response was generated locally by the StimaPulse deterministic engineering engine.*",
    ].join("\n");
  }

  const {
    pvKwp,
    inverterKw,
    batteryKwh,
    solarKwh,
    demandKwh,
    gridImportKwh,
    batteryThroughputKwh,
    renewablePct,
    selfConsumptionPct,
    curtailedKwh,
    unservedKwh,
    warnings,
  } = preview;

  const isNightOrSunset = q.includes("sunset") || q.includes("night") || q.includes("import") || q.includes("dark");
  const isBatteryQuestion = q.includes("battery") || q.includes("storage") || q.includes("autonomy") || q.includes("backup");
  const isGeneralSystemQuestion = q.includes("tell me") || q.includes("about") || q.includes("overview") || q.includes("explain") || q.includes("what is");

  const lines: string[] = [];

  if (isNightOrSunset) {
    lines.push("### Nighttime Energy Import & Grid Interaction");
    lines.push("");
    lines.push(
      "In this design, solar generation drops to zero after sunset (typically 18:30 to 19:00 across equatorial Kenya). Demand is then served according to your architecture:",
    );
    if (batteryKwh > 0) {
      lines.push(
        `- **Battery Discharge:** The ${batteryKwh.toFixed(1)} kWh battery bank discharges to meet evening demand until it reaches its minimum Depth-of-Discharge (DOD) threshold.`,
      );
      lines.push(
        `- **Grid Import:** Once stored battery energy is depleted or if evening load exceeds inverter discharge capacity, the remaining demand is supplied from the KPLC grid (modelled annual grid import: ${Math.round(gridImportKwh).toLocaleString("en-KE")} kWh/yr).`,
      );
    } else {
      lines.push(
        `- **No Storage:** As a pure grid-tied system without batteries, 100% of nighttime load is supplied directly by KPLC grid import (${Math.round(gridImportKwh).toLocaleString("en-KE")} kWh/yr).`,
      );
    }
    lines.push("");
  } else if (isBatteryQuestion) {
    lines.push("### Battery Storage Sizing & Dispatch");
    lines.push("");
    if (batteryKwh > 0) {
      lines.push(
        `This system incorporates a **${batteryKwh.toFixed(1)} kWh** battery bank matched to a **${inverterKw.toFixed(1)} kW** inverter.`,
      );
      lines.push(
        `- Annual energy throughput through storage: **${Math.round(batteryThroughputKwh).toLocaleString("en-KE")} kWh/yr**.`,
      );
      lines.push(
        `- Unserved load: **${unservedKwh.toFixed(1)} kWh/yr** (${unservedKwh === 0 ? "100% load reliability achieved" : "some unserved deficit during extended outages"}).`,
      );
    } else {
      lines.push(
        "This configuration currently has **no battery storage** configured (grid-tied PV architecture). All surplus solar during the day is self-consumed or curtailed, and nighttime load relies on the grid.",
      );
    }
    lines.push("");
  } else {
    lines.push("### StimaPulse System Engineering Summary");
    lines.push("");
  }

  lines.push("**Key Sizing & Generation Metrics:**");
  lines.push(`- **PV Array:** ${pvKwp.toFixed(1)} kWp`);
  lines.push(`- **Inverter Rating:** ${inverterKw.toFixed(1)} kW (DC/AC ratio: ${(pvKwp / (inverterKw || 1)).toFixed(2)}x)`);
  lines.push(`- **Battery Capacity:** ${batteryKwh > 0 ? `${batteryKwh.toFixed(1)} kWh` : "None (Grid-Tied)"}`);
  lines.push(`- **Annual Solar Yield:** ${Math.round(solarKwh).toLocaleString("en-KE")} kWh/yr`);
  lines.push(`- **Annual Site Demand:** ${Math.round(demandKwh).toLocaleString("en-KE")} kWh/yr`);
  if (renewablePct !== null) {
    lines.push(`- **Renewable Solar Share:** ${renewablePct.toFixed(1)}% of total consumption`);
  }
  if (selfConsumptionPct !== null) {
    lines.push(`- **Self-Consumption Rate:** ${selfConsumptionPct.toFixed(1)}% of solar used on site`);
  }
  if (curtailedKwh > 0) {
    lines.push(`- **Curtailed Energy:** ${Math.round(curtailedKwh).toLocaleString("en-KE")} kWh/yr (excess solar when export is prohibited and batteries are full)`);
  }

  if (warnings.length > 0) {
    lines.push("");
    lines.push("**Engineering Advisories:**");
    for (const w of warnings) {
      lines.push(`- ${w}`);
    }
  }

  lines.push("");
  lines.push("*Note: This response was generated locally by the StimaPulse deterministic engineering engine.*");

  return lines.join("\n");
}
