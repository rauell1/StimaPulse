import type { BuildableSystem, CableResult } from "@/domain/sizing";

/**
 * Single-line diagram for a sized system, as a device-independent list of
 * drawing primitives. One layout feeds the on-screen SVG, the downloadable
 * SVG, the vector PDF sheet and the proposal report, so every rendering of
 * the drawing carries exactly the same ratings and cable results.
 *
 * Coordinates are drawing units on a fixed landscape sheet (y grows down).
 * Protective device ratings are indicative (design current x 1.25, rounded
 * up to the next standard frame) and are labelled as such on the sheet.
 */

export const SLD_SHEET = { width: 1120, height: 760 } as const;

/** Drawings are printed on white paper in every theme. */
export const SLD_COLORS = {
  paper: "#ffffff",
  ink: "#17241f",
  muted: "#5a6b63",
  dc: "#c2410c",
  ac: "#1d4ed8",
  earth: "#15803d",
  bus: "#17241f",
  fill: "#f3f6f4",
  protection: "#fff7ed",
  warn: "#b91c1c",
} as const;

export type SldStroke = "dc" | "ac" | "earth" | "ink" | "muted";
export type SldTone = "ink" | "muted" | "dc" | "ac" | "earth" | "warn";
export type SldFill = "fill" | "protection" | "paper" | "bus" | "ac" | "dc";

export type SldPrimitive =
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; stroke: SldStroke; width?: number; dashed?: boolean }
  | { kind: "rect"; x: number; y: number; w: number; h: number; stroke: SldStroke; fill?: SldFill; width?: number }
  | { kind: "circle"; cx: number; cy: number; r: number; stroke: SldStroke; fill?: "fill" | "paper" }
  | { kind: "text"; x: number; y: number; text: string; size: number; tone?: SldTone; bold?: boolean; anchor?: "start" | "middle" | "end" };

export interface SldContext {
  projectName: string;
  siteName: string;
  gridAvailable: boolean;
  hasGenerator: boolean;
  peakLoadKw: number;
  /** Backed-up load; null when the saved record does not carry it. */
  essentialLoadKw: number | null;
  /** ISO date shown in the title block. */
  issuedOn: string;
  /**
   * Who issues the drawing, shown in the title block. Proposals pass the
   * customer-facing organization so the drawing carries its branding; the
   * Studio falls back to the platform name.
   */
  issuer?: string;
  /** One-way route lengths in metres, printed on the cable callouts when known. */
  runsM?: { pvString?: number; dcMain?: number; acOutput?: number; battery?: number };
}

export interface SldCheck {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
  /** The individual points behind a grouped check, when there are several. */
  items?: string[];
}

export interface SldLayout {
  width: number;
  height: number;
  primitives: SldPrimitive[];
}

const STANDARD_FRAMES_A = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600];

/** Next standard protective device frame for a design current (x 1.25). */
export function protectiveRatingA(designCurrentA: number): number {
  const required = designCurrentA * 1.25;
  return STANDARD_FRAMES_A.find(frame => frame >= required) ?? Math.ceil(required / 100) * 100;
}

export function cableLabel(name: string, cable: CableResult): string {
  const runs = cable.parallelRuns > 1 ? `${cable.parallelRuns} x ` : "";
  return `${name}: ${runs}${cable.sizeMm2} mm² Cu, ${fmt(cable.designCurrentA, 1)} A, ${fmt(cable.actualDropPct, 2)}% Vd`;
}

/** Engineering checks shown in the validation drawer, worst first. */
export function sldChecks(sizing: BuildableSystem): SldCheck[] {
  const checks: SldCheck[] = [];
  const circuits: Array<[string, string, CableResult | null]> = [
    ["pv-string", "PV string cable", sizing.cables.pvString],
    ["dc-main", "DC main cable", sizing.cables.dcMain],
    ["ac-output", "AC output cable", sizing.cables.acOutput],
    ["battery", "Battery cable", sizing.cables.battery],
  ];
  for (const [id, label, cable] of circuits) {
    if (!cable) continue;
    checks.push({
      id: `${id}-ampacity`,
      label: `${label} ampacity`,
      status: cable.ampacityCompliant ? "pass" : "fail",
      detail: `${fmt(cable.currentPerRunA, 1)} A per run against ${fmt(cable.deratedAmpacityA, 0)} A derated rating.`,
    });
    checks.push({
      id: `${id}-drop`,
      label: `${label} voltage drop`,
      status: cable.voltageDropCompliant ? "pass" : "fail",
      detail: `${fmt(cable.actualDropPct, 2)}% against a ${fmt(cable.maxDropPct, 1)}% limit.`,
    });
  }
  const ratio = sizing.pv.dcAcRatio;
  checks.push({
    id: "dc-ac-ratio",
    label: "DC/AC ratio",
    status: ratio >= 1 && ratio <= 1.4 ? "pass" : ratio <= 1.6 ? "warn" : "fail",
    detail: `${fmt(ratio, 2)} (1.00 to 1.40 keeps clipping low without idle inverter capacity).`,
  });
  checks.push({
    id: "pv-input-limit",
    label: "Inverter PV input limit",
    status: sizing.pv.actualKwp <= sizing.inverter.maxPvKwp + 1e-9 ? "pass" : "fail",
    detail: `${fmt(sizing.pv.actualKwp, 2)} kWp array on ${fmt(sizing.inverter.maxPvKwp, 1)} kWp of PV input.`,
  });
  if (sizing.batteryPerformance && sizing.battery.product) {
    const p = sizing.batteryPerformance;
    checks.push({ id: "battery-power", label: "Battery discharge power", status: p.powerSufficient ? "pass" : "fail", detail: p.powerSufficient ? `${fmt(sizing.battery.maxPowerKw, 1)} kW covers the essential load.` : "Discharge power is below the essential load." });
    checks.push({ id: "battery-autonomy", label: "Backup autonomy at end of life", status: p.autonomySufficient ? "pass" : "warn", detail: sizing.battery.backupHoursAtEndOfLife === null ? "Not assessed." : `${fmt(sizing.battery.backupHoursAtEndOfLife, 1)} h at end of life.` });
  }
  // Checks the catalog data cannot settle (exact datasheet limits, assumed
  // coefficients) are one item to confirm, not a list of look-alike warnings.
  const confirmations: string[] = [];
  for (const [index, check] of (sizing.equipmentCompatibility ?? []).entries()) {
    if (check.status === "not-assessed") confirmations.push(check.message);
    else checks.push({ id: `compatibility-${index}`, label: "Equipment compatibility", status: check.status === "pass" ? "pass" : "fail", detail: check.message });
  }
  const seen = [...checks.map(check => check.detail), ...confirmations].map(detail => detail.toLowerCase());
  for (const [index, warning] of sizing.warnings.entries()) {
    // Sizing repeats unassessed compatibility checks as warnings; list each once.
    const core = warning.replace(/^not assessed:\s*/i, "").toLowerCase();
    if (seen.some(detail => detail.includes(core) || core.includes(detail))) continue;
    if (/datasheet|assumed|estimate|confirm/i.test(warning)) confirmations.push(warning);
    else checks.push({ id: `sizing-warning-${index}`, label: "Sizing review", status: "warn", detail: warning });
  }
  if (confirmations.length) {
    checks.push({ id: "datasheet-confirmation", label: "Confirm with the equipment datasheets", status: "warn", detail: `${confirmations.length} rating${confirmations.length === 1 ? "" : "s"} could not be checked from catalog data alone. Confirm ${confirmations.length === 1 ? "it" : "them"} with the installer before buying.`, items: confirmations });
  }
  const rank = { fail: 0, warn: 1, pass: 2 } as const;
  return checks.sort((a, b) => rank[a.status] - rank[b.status]);
}

/** Share of checks passing, warnings counted at half weight (0-100). */
export function sldScore(checks: readonly SldCheck[]): number {
  if (checks.length === 0) return 100;
  const points = checks.reduce((sum, check) => sum + (check.status === "pass" ? 1 : check.status === "warn" ? 0.5 : 0), 0);
  return Math.round((points / checks.length) * 100);
}

export function layoutSld(sizing: BuildableSystem, context: SldContext): SldLayout {
  const p: SldPrimitive[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number, stroke: SldStroke, width = 2, dashed = false) =>
    p.push({ kind: "line", x1, y1, x2, y2, stroke, width, dashed });
  const box = (x: number, y: number, w: number, h: number, stroke: SldStroke = "ink", fill: "fill" | "protection" | "paper" = "fill") =>
    p.push({ kind: "rect", x, y, w, h, stroke, fill, width: 1.5 });
  const text = (x: number, y: number, value: string, size = 11, extra: Partial<Extract<SldPrimitive, { kind: "text" }>> = {}) =>
    p.push({ kind: "text", x, y, text: value, size, ...extra });
  /** Circuit breaker: a small box with a diagonal contact. */
  const breaker = (cx: number, cy: number, stroke: SldStroke, label: string, placement: "right" | "left" | "above" = "right") => {
    p.push({ kind: "rect", x: cx - 9, y: cy - 9, w: 18, h: 18, stroke, fill: "paper", width: 1.5 });
    line(cx - 6, cy + 6, cx + 6, cy - 6, stroke, 1.5);
    if (placement === "above") text(cx, cy - 14, label, 9.5, { tone: "muted", anchor: "middle" });
    else text(placement === "right" ? cx + 14 : cx - 14, cy + 4, label, 9.5, { tone: "muted", anchor: placement === "right" ? "start" : "end" });
  };
  /** Cable tag: size and construction, then design current, voltage drop and route length. */
  const callout = (x: number, y: number, name: string, cable: CableResult, tone: SldTone, construction: string, runM?: number) => {
    text(x, y, `${name}: ${cable.parallelRuns > 1 ? `${cable.parallelRuns} x ` : ""}${cable.sizeMm2} mm² ${construction}`, 9, { tone, bold: true });
    text(x, y + 12, `${fmt(cable.designCurrentA, 1)} A, ${fmt(cable.actualDropPct, 2)}% Vd${runM ? `, ${fmt(runM, 0)} m` : ""}${cable.compliant ? "" : " REVIEW"}`, 9, { tone: cable.compliant ? tone : "warn" });
  };
  const earth = (cx: number, cy: number) => {
    line(cx, cy, cx, cy + 10, "earth", 1.5);
    for (const [index, half] of [12, 8, 4].entries()) line(cx - half, cy + 10 + index * 4, cx + half, cy + 10 + index * 4, "earth", 1.5);
  };

  const { pv, inverter, battery, cables } = sizing;
  const hasBattery = Boolean(battery.product) && battery.nameplateKwh > 0;
  const acStroke: SldStroke = "ac";
  const runs = context.runsM ?? {};
  const poles = sizing.phase === "3P" ? 4 : 2;
  const dcCable = "1C Cu H1Z2Z2-K";
  const acCable = `${sizing.phase === "3P" ? 4 : 3}C Cu XLPE/SWA`;
  const maxDcV = inverter.product.pvElectricalSpecs?.maxDcVoltageV ?? 1000;

  // Sheet frame and heading.
  p.push({ kind: "rect", x: 12, y: 12, w: SLD_SHEET.width - 24, h: SLD_SHEET.height - 24, stroke: "ink", fill: "paper", width: 1.5 });
  text(36, 46, "SINGLE-LINE DIAGRAM", 16, { bold: true });
  text(36, 66, `${sizing.architecture} ${sizing.phase} system  |  ${fmt(pv.actualKwp, 2)} kWp PV  |  ${fmt(inverter.acKw, 1)} kW AC${hasBattery ? `  |  ${fmt(battery.nameplateKwh, 1)} kWh storage` : ""}`, 11, { tone: "muted" });

  // PV array.
  box(40, 96, 230, 104, "dc");
  for (let col = 0; col < 6; col++) for (let row = 0; row < 2; row++) p.push({ kind: "rect", x: 54 + col * 20, y: 110 + row * 26, w: 16, h: 22, stroke: "dc", fill: "paper", width: 1 });
  text(184, 118, "PV ARRAY", 11, { bold: true });
  text(184, 136, `${pv.panelCount} x ${pv.panel.watts} W`, 10);
  text(184, 152, `${pv.stringCount} str x ${pv.panelsPerString}`, 10);
  text(54, 186, `${pv.panel.brand} ${pv.panel.model}`, 9.5, { tone: "muted" });

  // PV string cable to the combiner.
  line(155, 200, 155, 250, "dc");
  callout(166, 222, "PV string", cables.pvString, "dc", dcCable, runs.pvString);

  // Combiner with string fuses and DC surge protection.
  box(70, 250, 170, 62, "dc", "protection");
  text(155, 270, "PV COMBINER", 10.5, { bold: true, anchor: "middle" });
  text(155, 286, `${pv.stringCount} x string fuse ${protectiveRatingA(cables.pvString.designCurrentA)} A gPV`, 9, { anchor: "middle", tone: "muted" });
  text(155, 301, "DC SPD Type 2", 9, { anchor: "middle", tone: "muted" });
  line(70, 281, 50, 281, "earth", 1.5, true);
  line(50, 281, 50, 680, "earth", 1.5, true);

  // DC main cable, isolator and on to the inverter.
  line(155, 312, 155, 388, "dc");
  callout(166, 336, "DC main", cables.dcMain, "dc", dcCable, runs.dcMain);
  breaker(155, 400, "dc", `DC isolator ${protectiveRatingA(cables.dcMain.designCurrentA)} A, ${maxDcV} V DC`);
  line(155, 409, 155, 440, "dc");
  line(155, 440, 420, 440, "dc");
  line(420, 440, 420, 400, "dc");

  // Inverter.
  box(360, 300, 230, 100, "ink");
  text(380, 322, "=", 16, { tone: "dc", bold: true });
  text(560, 386, "~", 18, { tone: "ac", bold: true, anchor: "end" });
  text(475, 334, inverter.units > 1 ? `${inverter.units} x INVERTER (PARALLEL)` : sizing.architecture === "grid-tied" ? "GRID-TIED INVERTER" : "HYBRID INVERTER-CHARGER", 10.5, { bold: true, anchor: "middle" });
  text(475, 352, `${inverter.product.brand} ${inverter.product.model}`, 9.5, { anchor: "middle" });
  text(475, 368, `${fmt(inverter.acKw, 1)} kW AC, ${inverter.product.mpptCount} MPPT, ${fmt(inverter.product.efficiencyFrac * 100, 1)}%`, 9.5, { anchor: "middle", tone: "muted" });

  // Battery branch.
  if (hasBattery && battery.product && cables.battery) {
    box(330, 560, 240, 98, "dc");
    for (let cell = 0; cell < 4; cell++) {
      line(352 + cell * 18, 588, 352 + cell * 18, 628, "dc", 2.5);
      line(361 + cell * 18, 596, 361 + cell * 18, 620, "dc", 1.5);
    }
    text(440, 584, "BATTERY + BMS", 11, { bold: true });
    text(440, 602, `${battery.banks} bank x ${battery.modulesPerBank} mod`, 10);
    text(440, 618, `${fmt(battery.nameplateKwh, 1)} kWh, ${fmt(battery.bankVoltageV, 1)} V`, 10);
    text(344, 648, `${battery.product.brand} ${battery.product.model}`, 9.5, { tone: "muted" });
    line(500, 400, 500, 490, "dc");
    breaker(500, 502, "dc", `Battery fuse/breaker ${protectiveRatingA(cables.battery.designCurrentA)} A`);
    line(500, 511, 500, 560, "dc");
    callout(510, 532, "Battery", cables.battery, "dc", "1C Cu flexible", runs.battery);
    // BMS communication to the inverter-charger.
    p.push({ kind: "line", x1: 330, y1: 600, x2: 300, y2: 600, stroke: "muted", width: 1.2, dashed: true });
    p.push({ kind: "line", x1: 300, y1: 600, x2: 300, y2: 524, stroke: "muted", width: 1.2, dashed: true });
    p.push({ kind: "line", x1: 300, y1: 524, x2: 446, y2: 524, stroke: "muted", width: 1.2, dashed: true });
    p.push({ kind: "line", x1: 446, y1: 524, x2: 446, y2: 400, stroke: "muted", width: 1.2, dashed: true });
    text(452, 470, `BMS link${battery.product.bmsProtocol ? ` (${battery.product.bmsProtocol})` : ""}`, 8.5, { tone: "muted" });
  }

  // AC output to the main LV busbar.
  line(590, 350, 700, 350, acStroke);
  breaker(700, 350, acStroke, `MCB ${protectiveRatingA(cables.acOutput.designCurrentA)} A ${poles}P, C`, "above");
  line(709, 350, 760, 350, acStroke);
  line(760, 350, 760, 262, acStroke);
  callout(612, 372, "AC output", cables.acOutput, "ac", acCable, runs.acOutput);

  // Monitoring.
  box(232, 470, 96, 26, "muted", "paper");
  text(280, 487, "DATA LOGGER", 8.5, { anchor: "middle", bold: true });
  p.push({ kind: "line", x1: 380, y1: 400, x2: 380, y2: 483, stroke: "muted", width: 1.2, dashed: true });
  p.push({ kind: "line", x1: 380, y1: 483, x2: 328, y2: 483, stroke: "muted", width: 1.2, dashed: true });

  const busY = 256;
  p.push({ kind: "rect", x: 730, y: busY - 4, w: 340, h: 8, stroke: "ink", fill: "bus", width: 1 });
  text(730, busY - 14, `MAIN LV BUSBAR ${sizing.phase === "3P" ? "400 V 3P+N" : "230 V 1P+N"}`, 10.5, { bold: true });

  // Point of common coupling.
  const pccX = 1030;
  if (context.gridAvailable) {
    line(pccX, busY - 4, pccX, 208, acStroke);
    breaker(pccX, 196, acStroke, `Incomer ${protectiveRatingA(currentFor(Math.max(context.peakLoadKw, inverter.acKw), sizing.phase))} A ${poles}P`, "left");
    line(pccX, 187, pccX, 160, acStroke);
    p.push({ kind: "circle", cx: pccX, cy: 144, r: 16, stroke: "ac", fill: "paper" });
    text(pccX, 148, "kWh", 9, { anchor: "middle", bold: true });
    line(pccX, 128, pccX, 104, acStroke);
    box(pccX - 70, 78, 100, 26, "ac", "paper");
    text(pccX - 20, 95, "GRID PCC", 10, { bold: true, anchor: "middle" });
    text(pccX - 22, 128, sizing.architecture === "grid-tied" || sizing.architecture === "hybrid" ? "Bidirectional meter" : "Utility meter", 9, { anchor: "end", tone: "muted" });
  } else {
    text(pccX - 40, 216, "No utility supply", 9.5, { tone: "muted", anchor: "middle" });
  }
  if (context.hasGenerator) {
    const genX = 855;
    line(genX, busY - 4, genX, 208, acStroke);
    breaker(genX, 196, acStroke, `ATS ${poles}P`);
    p.push({ kind: "circle", cx: genX, cy: 154, r: 18, stroke: "ink", fill: "paper" });
    text(genX, 159, "G", 13, { anchor: "middle", bold: true });
  }

  // Load feeders.
  const feeders: Array<{ x: number; title: string; detail: string; currentA: number }> = [
    { x: 800, title: "ESSENTIAL LOADS", detail: context.essentialLoadKw === null ? "Backed-up circuits" : `${fmt(context.essentialLoadKw, 1)} kW backed up`, currentA: currentFor(context.essentialLoadKw ?? context.peakLoadKw, sizing.phase) },
    { x: 910, title: "SITE LOADS", detail: `${fmt(context.peakLoadKw, 1)} kW peak`, currentA: currentFor(context.peakLoadKw, sizing.phase) },
  ];
  if (sizing.evCharger) {
    const evKw = sizing.evCharger.count * sizing.evCharger.product.ratedKw;
    feeders.push({ x: 1020, title: "EV CHARGERS", detail: `${sizing.evCharger.count} x ${fmt(sizing.evCharger.product.ratedKw, 1)} kW`, currentA: currentFor(evKw, sizing.phase) });
  }
  for (const feeder of feeders) {
    line(feeder.x, busY + 4, feeder.x, 452, acStroke);
    breaker(feeder.x, 300, acStroke, `${protectiveRatingA(feeder.currentA)} A ${poles}P`);
    p.push({ kind: "rect", x: feeder.x - 48, y: 452, w: 96, h: 54, stroke: "ac", fill: "fill", width: 1.5 });
    text(feeder.x, 474, feeder.title, 8.5, { anchor: "middle", bold: true });
    text(feeder.x, 492, feeder.detail, 8.5, { anchor: "middle", tone: "muted" });
  }

  // AC surge protection and earthing.
  line(1070, busY, 1090, busY, acStroke);
  line(1090, busY, 1090, 330, acStroke, 1.5);
  p.push({ kind: "rect", x: 1080, y: 330, w: 20, h: 30, stroke: "ac", fill: "protection", width: 1.5 });
  text(1076, 350, "AC SPD", 8.5, { anchor: "end", tone: "muted" });
  line(1090, 360, 1090, 580, "earth", 1.5, true);
  line(1090, 580, 620, 580, "earth", 1.5, true);
  line(620, 580, 620, 680, "earth", 1.5, true);
  line(50, 680, 620, 680, "earth", 1.5, true);
  earth(300, 680);
  box(420, 668, 96, 24, "earth", "paper");
  text(468, 684, "N-E LINK (TN-S)", 8.5, { anchor: "middle", bold: true, tone: "earth" });
  text(318, 706, "Main earth electrode, bonded PV frames and SPDs", 9, { tone: "earth" });

  // Title block.
  const tx = 640, ty = 600, tw = 456, th = 136;
  p.push({ kind: "rect", x: tx, y: ty, w: tw, h: th, stroke: "ink", fill: "paper", width: 1.5 });
  line(tx, ty + 34, tx + tw, ty + 34, "ink", 1);
  line(tx + 300, ty + 34, tx + 300, ty + th, "ink", 1);
  text(tx + 12, ty + 22, truncate(context.projectName || "Untitled project", 52), 12, { bold: true });
  text(tx + 12, ty + 54, `Site: ${truncate(context.siteName || "Not named", 40)}`, 9.5);
  text(tx + 12, ty + 72, `Catalog: ${truncate(sizing.catalogVersion, 38)}`, 9.5, { tone: "muted" });
  text(tx + 12, ty + 90, "Ratings are indicative for design review.", 9.5, { tone: "muted" });
  text(tx + 12, ty + 108, "Not for construction without engineer approval.", 9.5, { tone: "warn" });
  text(tx + 312, ty + 54, truncate(context.issuer || "StimaPulse Studio", 24), 10, { bold: true });
  text(tx + 312, ty + 72, `Issued ${context.issuedOn}`, 9.5);
  text(tx + 312, ty + 90, "Drawing SLD-001  Rev A", 9.5);
  text(tx + 312, ty + 108, "Scale: not to scale", 9.5, { tone: "muted" });

  // Legend.
  const lx = 36, ly = 732;
  for (const [index, [stroke, label]] of ([["dc", "DC circuit"], ["ac", "AC circuit"], ["earth", "Protective earth"], ["muted", "Control link"]] as const).entries()) {
    const x = lx + index * 130;
    line(x, ly - 4, x + 26, ly - 4, stroke, 2, stroke === "earth" || stroke === "muted");
    text(x + 32, ly, label, 9, { tone: "muted" });
  }

  return { width: SLD_SHEET.width, height: SLD_SHEET.height, primitives: p };
}

function currentFor(kw: number, phase: "1P" | "3P"): number {
  return phase === "3P" ? (kw * 1000) / (Math.sqrt(3) * 400) : (kw * 1000) / 230;
}

function fmt(value: number, digits: number): string {
  return Number.isFinite(value) ? value.toFixed(digits) : "n/a";
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 3)}...` : value;
}
