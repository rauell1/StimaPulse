import { z } from "zod";
import { type Field, waterTemplate } from "./workflow-catalog";

export type RecordData = Record<string, string | number | undefined | Record<string, string | number | undefined>[]>;
export type RecordSummary = { metrics: { label: string; value: string }[]; warnings: string[] };

function fieldSchema(field: Field): z.ZodType {
  let schema: z.ZodType;
  if (field.type === "number") {
    schema = z.union([z.string(), z.number()]).transform(Number).pipe(z.number().finite().min(field.min ?? 0).max(field.max ?? 1_000_000));
  } else if (field.type === "date") {
    schema = z.string().date();
  } else if (field.type === "url") {
    schema = z.string().url().max(2000).refine((value) => /^https:\/\//i.test(value), "Use an HTTPS evidence link.");
  } else if (field.type === "select") {
    schema = z.string().refine((value) => field.options?.includes(value), "Select a listed option.");
  } else {
    schema = z.string().trim().min(field.required ? 1 : 0).max(field.type === "notes" ? 4000 : 300);
  }
  // Blank is missing, never zero. Reject arrays/booleans before numeric coercion.
  return z.preprocess((value) => typeof value === "string" && !value.trim() ? undefined : value,
    field.required ? schema : schema.optional());
}

export function parseWaterRecord(kind: string, input: unknown): RecordData {
  const template = waterTemplate(kind);
  if (!template) throw new Error("Choose a supported record type.");
  const shape: Record<string, z.ZodType> = {};
  for (const field of template.fields) shape[field.key] = fieldSchema(field);
  for (const table of template.tables ?? []) {
    const columns = Object.fromEntries(table.fields.map((field) => [field.key, fieldSchema(field)]));
    shape[table.key] = z.array(z.object(columns).strict()).min(table.minRows ?? 0).max(100);
  }
  const parsed = z.object(shape).strict().safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = template.fields.find((candidate) => candidate.key === issue.path[0]);
    const table = template.tables?.find((candidate) => candidate.key === issue.path[0]);
    const column = table?.fields.find((candidate) => candidate.key === issue.path[2]);
    const location = field?.label ?? (table ? `${table.label}${typeof issue.path[1] === "number" ? `, row ${issue.path[1] + 1}` : ""}${column ? `, ${column.label}` : ""}` : "Record");
    throw new Error(`${location}: ${issue.message}`);
  }
  const data = parsed.data as RecordData;
  // Validate semantic relationships as well as individual field types.
  summarizeWaterRecord(kind, data);
  return data;
}

const round = (value: number, digits = 2) => value.toFixed(digits);
const number = (data: RecordData, key: string) => data[key] as number;
const rows = (data: RecordData, key: string) => (data[key] ?? []) as Record<string, string | number>[];
function requireCondition(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// Exact minor-unit arithmetic: quantities have 3 decimals, rates 2, tax 2.
function scaled(value: number, places: number): bigint {
  const factor = 10 ** places;
  requireCondition(Math.abs(value * factor - Math.round(value * factor)) < 0.00001,
    `Use at most ${places} decimal places for quantity, rate or tax.`);
  return BigInt(Math.round(value * factor));
}
const money = (cents: bigint) => `${cents / BigInt(100)}.${(cents % BigInt(100)).toString().padStart(2, "0")}`;

export function quotationLineAmounts(line: Record<string, string | number>) {
  const quantity = scaled(Number(line.quantity), 3);
  const rate = scaled(Number(line.rate), 2);
  const taxRate = scaled(Number(line.tax), 2);
  const amount = line.supply === "new" ? (quantity * rate + BigInt(500)) / BigInt(1000) : BigInt(0);
  const tax = (amount * taxRate + BigInt(5000)) / BigInt(10000);
  return { amount, tax, amountText: money(amount), taxText: money(tax), totalText: money(amount + tax) };
}

export function summarizeWaterRecord(kind: string, data: RecordData): RecordSummary {
  const result: RecordSummary = { metrics: [], warnings: [] };
  const metric = (label: string, value: string) => result.metrics.push({ label, value });
  const warn = (condition: boolean, message: string) => { if (condition) result.warnings.push(message); };
  for (const row of rows(data, "intervals")) {
    requireCondition(Number(row.to) > Number(row.from), "Interval end must be deeper than its start.");
  }
  if (kind === "survey-drilling") {
    if (data.drilledDepth !== undefined && data.effectiveDepth !== undefined) {
      requireCondition(number(data, "effectiveDepth") <= number(data, "drilledDepth"), "Effective depth cannot exceed drilled depth.");
    }
  }
  if (kind === "camera") {
    const column = number(data, "probeDepth") - number(data, "staticLevel");
    requireCondition(column >= 0, "Probe depth cannot be shallower than the static water level.");
    requireCondition(rows(data, "intervals").every((row) => Number(row.to) <= number(data, "probeDepth")), "An observation cannot extend below the probe depth.");
    metric("Observed water column", `${round(column)} m`);
    result.warnings.push("Water column is not a sustainable-yield assessment.");
  }
  if (kind === "test-series") {
    const pumping = rows(data, "pumping");
    const recovery = rows(data, "recovery");
    const swl = number(data, "staticLevel");
    for (const series of [pumping, recovery]) {
      requireCondition(series.every((row, index) => index === 0 || Number(row.minute) > Number(series[index - 1].minute)), "Elapsed minutes must increase within each series.");
      requireCondition(series.every((row) => Number(row.level) >= swl), "Water levels must be at or below the static level; check the measurement datum.");
    }
    const last = pumping.at(-1);
    requireCondition(Boolean(last), "At least one pumping observation is required.");
    const drawdown = Number(last!.level) - swl;
    requireCondition(drawdown > 0, "Final pumping drawdown must be positive.");
    metric("Final drawdown", `${round(drawdown)} m`);
    metric("Final-observation specific capacity", `${round(Number(last!.flow) / drawdown, 3)} m³/h/m`);
    if (recovery.length) {
      const residual = Number(recovery.at(-1)!.level) - swl;
      metric("Final residual drawdown", `${round(residual)} m`);
      metric("Recovery relative to final pumping drawdown", `${round((1 - residual / drawdown) * 100)}%`);
      warn(residual > drawdown, "Recovery level is deeper than the final pumping level; review the observations.");
    }
    if (data.intakeDepth !== undefined) warn(pumping.some((row) => Number(row.level) >= number(data, "intakeDepth")), "A pumping level reaches or passes the pump intake depth.");
    if (data.designYield !== undefined || data.maxHours !== undefined) requireCondition(Boolean(data.recommendationBy), "Identify the author or source of the design-yield / hours recommendation.");
    if (data.designYield !== undefined && data.maxHours !== undefined) metric("Production at entered recommendation", `${round(number(data, "designYield") * number(data, "maxHours"))} m³/day`);
    result.warnings.push("Specific capacity uses the final observation; no aquifer model or safe yield is inferred automatically.");
  }
  if (kind === "equipment") {
    const curve = [...rows(data, "curve")].sort((a, b) => Number(a.flow) - Number(b.flow));
    requireCondition(curve.length >= 2 && curve.every((point, i) => i === 0 || Number(point.flow) > Number(curve[i - 1].flow)), "Provide at least two distinct flow points on the same manufacturer curve.");
    const flow = number(data, "flow");
    const upper = curve.findIndex((point) => Number(point.flow) >= flow);
    if (upper < 0 || flow < Number(curve[0].flow)) {
      result.warnings.push("Design flow is outside the supplied curve; no extrapolation or selection approval is provided.");
    } else {
      const a = curve[Math.max(0, upper - 1)]; const b = curve[upper];
      const head = a === b ? Number(b.head) : Number(a.head) + (Number(b.head) - Number(a.head)) * (flow - Number(a.flow)) / (Number(b.flow) - Number(a.flow));
      metric("Interpolated manufacturer head at design flow", `${round(head)} m`);
      metric("Head margin versus entered TDH", `${round(head - number(data, "head"))} m`);
      warn(head < number(data, "head"), "Candidate curve does not reach the required head at design flow.");
    }
    warn(data.motorPhase !== data.controllerPhase, "Controller output phase does not match the motor.");
    warn(number(data, "controllerKw") < number(data, "motorKw"), "Controller rated output power is below motor rated power.");
    warn(number(data, "controllerCurrent") < number(data, "motorCurrent"), "Controller output current is below motor nameplate current.");
    result.warnings.push("Confirm motor voltage, duty, starting/overload capacity, cable derating and voltage drop, pipe losses, protection, and the actual system-curve intersection before procurement.");
  }
  if (kind === "solarization") {
    const series = number(data, "series"); const parallel = number(data, "parallel");
    requireCondition(Number.isInteger(series) && Number.isInteger(parallel), "Module and string counts must be whole numbers.");
    requireCondition(number(data, "mpptMin") < number(data, "mpptMax") && number(data, "mpptMax") <= number(data, "dcMax"), "Controller MPPT limits must be ordered and within the absolute DC limit.");
    requireCondition(number(data, "hotVmp") <= number(data, "coldVmp") && number(data, "coldVmp") < number(data, "coldVoc"), "Check the hot Vmp, cold Vmp and cold Voc values.");
    const voc = series * number(data, "coldVoc"); const hot = series * number(data, "hotVmp"); const cold = series * number(data, "coldVmp");
    const current = parallel * number(data, "isc");
    metric("Array rated power", `${round(series * parallel * number(data, "moduleW") / 1000)} kWp`);
    metric("Cold-condition string Voc", `${round(voc)} V`);
    metric("Operating string voltage range", `${round(hot)} to ${round(cold)} V`);
    metric("Array design short-circuit current", `${round(current)} A`);
    warn(voc >= number(data, "dcMax"), "Cold string Voc reaches or exceeds the controller maximum DC voltage.");
    warn(hot < number(data, "mpptMin") || cold > number(data, "mpptMax"), "Operating string voltage falls outside the controller MPPT window.");
    warn(current > number(data, "inputCurrent"), "Array short-circuit current exceeds the entered controller limit.");
    result.warnings.push("Also confirm controller startup voltage, allowed PV power, per-input limits, and protection. Pump output is not predicted by these electrical checks.");
  }
  if (kind === "quotation") {
    requireCondition(typeof data.currency === "string" && /^[A-Z]{3}$/.test(data.currency), "Enter an uppercase three-letter currency code.");
    let subtotal = BigInt(0); let tax = BigInt(0);
    for (const line of rows(data, "lines")) {
      const amounts = quotationLineAmounts(line);
      subtotal += amounts.amount; tax += amounts.tax;
    }
    metric("Subtotal", `${data.currency} ${money(subtotal)}`);
    metric("Tax at entered line rates", `${data.currency} ${money(tax)}`);
    metric("Quotation total", `${data.currency} ${money(subtotal + tax)}`);
    result.warnings.push("Rates and tax treatment are entered for this quotation. Reused and excluded items carry zero charge; verify availability and suitability separately.");
  }
  if (kind === "service") {
    requireCondition(data.status !== "completed" || Boolean(data.acceptance), "Record post-service test results and acceptance before marking work completed.");
    requireCondition(data.claimStatus === "not-requested" || Boolean(data.claimReference), "Enter a claim reference for a submitted or decided warranty claim.");
    if (data.warrantyUntil) metric("Documented warranty expiry", String(data.warrantyUntil));
    if (data.nextService) metric("Next service due", String(data.nextService));
    result.warnings.push("Warranty decisions must be supported by supplier evidence; an expiry date does not establish claim eligibility.");
  }
  return result;
}
