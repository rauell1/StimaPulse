import type { PreviewInputs, PreviewResult } from "./schema";
const WARNING_TITLES: Record<string, string> = {
  "horizontal-sunlight": "Sunlight is estimated on a flat surface",
  "unserved-demand": "Some demand is unmet",
  "ev-window-too-small": "EV charging does not fit its time window",
  "inverter-clipping": "Inverter clipping is modelled",
  "curtailment-no-export": "Some solar energy cannot be used",
  "curtailment-export-cap": "The export limit wastes some solar energy",
  "high-reserve": "Battery reserve is set high",
  "high-dc-ac-ratio": "Solar array is large for the inverter",
  "hourly-weather-unavailable": "Hourly weather data was not available",
};
/** Turn an unmapped engine code such as "new-check" into "New check". */
const readableCode = (code: string) => { const words = code.replace(/[-_]+/g, " ").trim(); return words.charAt(0).toUpperCase() + words.slice(1); };
export interface CalculationFinding { title: string; severity: "info" | "warning" | "error"; evidence: string; action: string }
/** Describe stored outputs, without claiming an untested cause or rerunning the model. */
export function explainCalculation(inputs: PreviewInputs, outputs: PreviewResult): CalculationFinding[] {
  const findings: CalculationFinding[] = [];
  const d = outputs.dispatch, sizing = inputs.engineeringSizing;
  if (d.unservedKwhDay + d.evUnservedKwhDay > .001) findings.push({ title: "Some demand is unmet", severity: "error", evidence: `Site shortfall: ${d.unservedKwhDay.toFixed(1)} kWh/day; EV shortfall: ${d.evUnservedKwhDay.toFixed(1)} kWh/day.`, action: "Review outage hours, essential loads, inverter power, battery energy and EV schedules before procurement." });
  if (d.clippedKwhDay > .001) findings.push({ title: "Inverter clipping is modelled", severity: "warning", evidence: `${d.clippedKwhDay.toFixed(1)} kWh/day is limited by the modelled conversion capacity.`, action: "Compare inverter capacity and DC/AC ratio using the same load and solar assumptions. A larger inverter may cost more without recovering all losses." });
  if (d.curtailedKwhDay > .001) findings.push({ title: "Some solar energy cannot be used", severity: "warning", evidence: `${d.curtailedKwhDay.toFixed(1)} kWh/day is curtailed. Export permission: ${inputs.grid.exportAllowed ? "enabled" : "disabled"}.`, action: "Review daytime demand, battery charging limits and permitted exports. Do not assume export revenue without approval." });
  if (d.gridImportKwhDay > .001) findings.push({ title: "Grid energy is still required", severity: "info", evidence: `${d.gridImportKwhDay.toFixed(1)} kWh/day is imported; battery reserve is ${(inputs.battery.reserveFrac * 100).toFixed(0)}%.`, action: "Review the hourly import periods alongside battery charge, demand and discharge limits. Imports alone do not identify an equipment fault." });
  if (outputs.annual && outputs.annual.annual.unservedKwh > .001) findings.push({ title: "Annual demand is not fully served", severity: "error", evidence: `${outputs.annual.annual.unservedKwh.toFixed(1)} kWh is unserved in the saved chronological annual simulation.`, action: "Review seasonal outages and capacity limits in the annual results even if the representative day has no shortfall." });
  if (sizing?.batteryPerformance && (!sizing.batteryPerformance.powerSufficient || !sizing.batteryPerformance.autonomySufficient)) findings.push({ title: "Battery backup needs review", severity: "warning", evidence: `Power check: ${sizing.batteryPerformance.powerSufficient ? "sufficient" : "insufficient"}; end-of-life autonomy check: ${sizing.batteryPerformance.autonomySufficient ? "sufficient" : "insufficient"}.`, action: "Review essential load, battery discharge power and required backup duration before choosing storage." });
  const checks = sizing?.equipmentCompatibility ?? [];
  const equipmentAction = "Confirm the exact datasheets, firmware, BMS pairing, wiring and protection with the installer.";
  for (const check of checks.filter(c => c.status === "fail")) findings.push({ title: "Equipment compatibility failed", severity: "error", evidence: check.message, action: equipmentAction });
  const unassessed = checks.filter(c => c.status === "not-assessed");
  if (unassessed.length) findings.push({ title: "Equipment compatibility is not assessed", severity: "warning", evidence: unassessed.map(c => c.message).join(" "), action: equipmentAction });
  if (!sizing) findings.push({ title: "Exact equipment is not captured", severity: "warning", evidence: "This result has no saved equipment sizing snapshot.", action: "Select verified equipment ratings and calculate again before obtaining a final bill of materials." });
  if (!inputs.tariff.evidence) findings.push({ title: "Electricity prices need confirmation", severity: "warning", evidence: `Tariff source: ${inputs.tariff.source}. No bill review evidence is saved.`, action: "Review a current bill and record the applicable prices before relying on savings." });
  // Engine warnings that repeat a dispatch finding above are not listed twice.
  const covered = new Set([d.unservedKwhDay > .001 && "unserved-demand", d.clippedKwhDay > .001 && "inverter-clipping", d.curtailedKwhDay > .001 && "curtailment-no-export"]);
  for (const warning of outputs.warnings.filter(w => !covered.has(w.code))) findings.push({ title: WARNING_TITLES[warning.code] ?? readableCode(warning.code), severity: warning.severity, evidence: warning.message, action: "Review the related assessment input and calculate again if it changes." });
  if (!findings.length) findings.push({ title: "No material limit identified by these checks", severity: "info", evidence: "The saved representative-day result reports no material shortfall, clipping or curtailment.", action: "Confirm measured demand, seasonal weather, equipment availability and installation conditions. This is not engineering certification." });
  return findings;
}
