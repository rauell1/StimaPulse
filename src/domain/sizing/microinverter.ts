import { z } from "zod";

const positive = z.number().finite().positive();
export const microinverterRequestSchema = z.object({
  targetAcKw: positive.max(1000), model: z.string().trim().min(1).max(120),
  acWattsPerUnit: positive.min(1).max(10000), panelsPerUnit: z.number().int().min(1).max(8),
  maxUnitsPerBranch: z.number().int().min(1).max(100), panelWatts: positive.max(2000),
  panelVocV: positive, panelVmpV: positive, panelIscA: positive,
  maxDcVoltageV: positive.nullable(), mpptMinV: positive.nullable(), mpptMaxV: positive.nullable(), maxInputCurrentA: positive.nullable(), maxPanelWatts: positive.nullable(),
  minimumAmbientC: z.number().finite().min(-40).max(60),
  vocTemperatureCoeffFracPerC: z.number().finite().negative().gt(-0.02).nullable(),
  panelPrice: z.number().finite().nonnegative().max(1_000_000_000), inverterPrice: z.number().finite().nonnegative().max(1_000_000_000),
  installationAndBos: z.number().finite().nonnegative().max(1_000_000_000), vatFrac: z.number().finite().min(0).max(1),
});
export type MicroinverterRequest = z.infer<typeof microinverterRequestSchema>;

/** Separate AC-coupled architecture: no central inverter, DC string or battery BOM. */
export function sizeMicroinverterSystem(input: MicroinverterRequest) {
  const r = microinverterRequestSchema.parse(input);
  const units = Math.ceil(r.targetAcKw * 1000 / r.acWattsPerUnit);
  if (units > 100_000) throw new Error("Microinverter count exceeds supported planning limits.");
  const panels = units * r.panelsPerUnit;
  const branches = Math.ceil(units / r.maxUnitsPerBranch);
  const coldVocV = r.vocTemperatureCoeffFracPerC === null ? null
    : r.panelVocV * (1 + Math.max(0, 25 - r.minimumAmbientC) * -r.vocTemperatureCoeffFracPerC);
  const verified = [r.maxDcVoltageV, r.mpptMinV, r.mpptMaxV, r.maxInputCurrentA, r.maxPanelWatts, coldVocV].every(v => v !== null);
  const warnings: string[] = [];
  if (!verified) warnings.push("Electrical compatibility is not assessed. Enter exact panel temperature coefficient and microinverter input limits from the datasheets.");
  if (coldVocV !== null && r.maxDcVoltageV !== null && coldVocV > r.maxDcVoltageV) warnings.push("Cold panel open-circuit voltage exceeds the absolute DC input limit.");
  if ((r.mpptMinV !== null && r.panelVmpV < r.mpptMinV) || (r.mpptMaxV !== null && r.panelVmpV > r.mpptMaxV)) warnings.push("Panel operating voltage is outside the microinverter MPPT window at STC.");
  if (r.maxInputCurrentA !== null && r.panelIscA * 1.25 > r.maxInputCurrentA) warnings.push("Panel design current exceeds the entered per-input current limit.");
  if (r.mpptMinV !== null && r.mpptMaxV !== null && r.mpptMinV >= r.mpptMaxV) throw new Error("MPPT minimum must be below maximum.");
  if (r.maxPanelWatts !== null && r.panelWatts > r.maxPanelWatts) warnings.push("Panel watts exceed the manufacturer per-input power limit.");
  const preVat = panels * r.panelPrice + units * r.inverterPrice + r.installationAndBos;
  if (!Number.isFinite(preVat) || preVat * (1 + r.vatFrac) > 1_000_000_000_000) throw new Error("Quotation exceeds supported planning limits.");
  return {
    architecture: "microinverter" as const, units, panels, branches,
    actualAcKw: units * r.acWattsPerUnit / 1000, pvKwp: panels * r.panelWatts / 1000,
    coldVocV, electricalStatus: !verified ? "not-assessed" : warnings.length ? "review-required" : "screening-passed",
    warnings, preVat, vat: preVat * r.vatFrac, total: preVat * (1 + r.vatFrac),
    lineItems: [{ description: "Solar panels", quantity: panels, unitPrice: r.panelPrice, total: panels * r.panelPrice },
      { description: r.model, quantity: units, unitPrice: r.inverterPrice, total: units * r.inverterPrice },
      { description: "Quoted mounting, branch cabling, protection and installation", quantity: 1, unitPrice: r.installationAndBos, total: r.installationAndBos }],
  };
}
