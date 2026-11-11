import { createHash } from "node:crypto";
import { z } from "zod";
import { APPROVED_REGIONAL_TARIFFS, KPLC_STANDARD_SURCHARGES_EFFECTIVE_FROM, reviewedTariffProfileSchema, tariffSurchargesSchema } from "@/domain/tariffs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CODES = ["DC", "DC1", "DC2", "SC1", "SC2", "SC3", "CI1", "CI2", "CI3"];
export const KPLC_SNAPSHOT_SLUG = "stimatracker-kplc-tariffs";
export const KPLC_SCAN_COMPONENT = "kplc-tariff-scan";

function ratesHash(value: { baseEffectiveFrom: string; surchargesEffectiveFrom: string; profiles: readonly { structure: unknown }[] }) {
  return createHash("sha256").update(JSON.stringify({ baseEffectiveFrom: value.baseEffectiveFrom,
    surchargesEffectiveFrom: value.surchargesEffectiveFrom, structures: value.profiles.map(profile => profile.structure) })).digest("hex");
}

export class TariffSourceError extends Error {
  constructor(public readonly code: string) { super(code); }
}

export function htmlText(html: string): string {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, value: string) => {
      const code = value[0].toLowerCase() === "x" ? parseInt(value.slice(1), 16) : Number(value);
      return code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&ndash;|&mdash;/gi, "-")
    .replace(/\s+/g, " ").trim();
}

function monthDate(month: string, year: string, now: Date) {
  const index = MONTHS.findIndex(name => name.toLowerCase() === month.toLowerCase());
  if (index < 0 || Number(year) < 2020) throw new TariffSourceError("source_date_invalid");
  const date = `${year}-${String(index + 1).padStart(2, "0")}-01`;
  if (date > now.toISOString().slice(0, 10)) throw new TariffSourceError("source_date_in_future");
  return date;
}

function amount(text: string, allowFractionalMinor = false): number {
  const plain = text.trim().replace(/^(?:KES|KSh)\s*/i, "").replace(/\s*(?:KES|KSh)\s*$/i, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,4})?$/.test(plain)) throw new TariffSourceError("source_amount_invalid");
  const value = Number(plain.replaceAll(",", "")) * 100;
  if (!Number.isFinite(value) || value > 10_000_000) throw new TariffSourceError("source_amount_invalid");
  return allowFractionalMinor ? value : Math.round(value);
}

function tableRows(table: string): string[][] {
  return Array.from(table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi), row =>
    Array.from(row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]\s*>/gi), cell => htmlText(cell[1])));
}

export const kplcSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  capturedAt: z.iso.datetime(),
  baseEffectiveFrom: z.iso.date(),
  surchargesEffectiveFrom: z.iso.date(),
  monthlyUpdated: z.boolean(),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  ratesHash: z.string().regex(/^[a-f0-9]{64}$/),
  profiles: z.array(reviewedTariffProfileSchema).length(9),
}).superRefine((snapshot, ctx) => {
  const capturedDay = snapshot.capturedAt.slice(0, 10);
  if (snapshot.baseEffectiveFrom > capturedDay || snapshot.surchargesEffectiveFrom > capturedDay
    || snapshot.ratesHash !== ratesHash(snapshot)) {
    ctx.addIssue({ code: "custom", message: "Invalid snapshot dates or price hash" });
  }
  const expected = APPROVED_REGIONAL_TARIFFS.map(profile => profile.slug);
  const actual = snapshot.profiles.map(profile => profile.slug);
  if (new Set(actual).size !== expected.length || expected.some(slug => !actual.includes(slug))) {
    ctx.addIssue({ code: "custom", message: "Incomplete KPLC customer classes" });
  }
  for (const profile of snapshot.profiles) {
    if (profile.countryCode !== "KE" || profile.currency !== "KES" || profile.sourceUrl !== "https://www.stimatracker.com/"
      || profile.effectiveFrom !== snapshot.baseEffectiveFrom || !profile.structure.surcharges
      || profile.approvalStatus !== "trusted_source" || profile.lastReviewed !== capturedDay) {
      ctx.addIssue({ code: "custom", message: "Invalid KPLC snapshot provenance" });
    }
  }
});
export type KplcSnapshot = z.infer<typeof kplcSnapshotSchema>;

/** One month of KPLC pass-through charges, minor units (KES cents) per kWh. */
export interface MonthlySurcharges {
  /** First day of the month the charges apply to, YYYY-MM-01. */
  period: string;
  fccPerKwhMinor: number;
  ferfaPerKwhMinor: number;
  infaPerKwhMinor: number;
  warmaPerKwhMinor: number;
}

/**
 * Newest row of StimaTracker's /historic table "Values of FCC, FERFA, IA and
 * WARMA surcharges" (Period, Fuel Cost Charge, Foreign Exchange Fluctuation
 * Adjustment, Inflation Adjustment, WARMA Levy, all KES per kWh). The site
 * moved the monthly charges here from its home page. Fails closed when the
 * table, its headings or the newest row are not as expected.
 */
export function parseStimaTrackerMonthly(html: string, now = new Date()): MonthlySurcharges {
  const clean = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const tables = Array.from(clean.matchAll(/<table\b[^>]*>[\s\S]*?<\/table\s*>/gi), match => match[0]).filter(table => {
    const headings = Array.from(table.matchAll(/<th\b[^>]*>([\s\S]*?)(?=<th\b|<\/th\s*>|<\/tr\s*>)/gi), match => htmlText(match[1])).join(" | ");
    return /Fuel Cost Charge/i.test(headings) && /Foreign Exchange/i.test(headings) && /Inflation/i.test(headings) && /WARMA/i.test(headings);
  });
  if (tables.length !== 1) throw new TariffSourceError("monthly_table_missing_or_ambiguous");
  const body = tables[0].replace(/<thead\b[\s\S]*?<\/thead\s*>/i, "");
  // Cells are not always closed (<td>3.22 <td>0.87 ...), so split on <td>.
  const rows = Array.from(body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi), row =>
    row[1].split(/<td\b[^>]*>/i).slice(1).map(cell => htmlText(cell)));
  const dated = rows.filter(row => /^20\d{2}-(0[1-9]|1[0-2])$/.test(row[0] ?? ""));
  if (dated.length === 0) throw new TariffSourceError("monthly_date_missing");
  const newest = dated.reduce((a, b) => (b[0] > a[0] ? b : a));
  if (newest.length !== 5) throw new TariffSourceError("monthly_charge_missing_or_invalid");
  const period = `${newest[0]}-01`;
  if (period > now.toISOString().slice(0, 10)) throw new TariffSourceError("source_date_in_future");
  const [fcc, ferfa, infa, warma] = newest.slice(1).map(cell => amount(cell, true));
  if (fcc <= 0 || fcc > 2_000 || ferfa < 0 || ferfa > 1_000 || infa < 0 || infa > 500 || warma < 0 || warma > 100) {
    throw new TariffSourceError("monthly_charge_missing_or_invalid");
  }
  return { period, fccPerKwhMinor: Math.round(fcc), ferfaPerKwhMinor: Math.round(ferfa), infaPerKwhMinor: Math.round(infa), warmaPerKwhMinor: warma };
}

/** Adapter for the schedule shown in the supplied StimaTracker PDF. Fail closed on layout changes. */
export function parseStimaTracker(html: string, now = new Date(), previous?: KplcSnapshot, monthly?: MonthlySurcharges | null): KplcSnapshot {
  const clean = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const text = htmlText(clean);
  if (!/Kenya|KPLC/i.test(text)) throw new TariffSourceError("source_identity_missing");
  const effectiveMatches = Array.from(text.matchAll(/current schedule of tariffs is effective from\s+([A-Za-z]+)\s+(20\d{2})/gi));
  if (effectiveMatches.length !== 1) throw new TariffSourceError("base_effective_date_missing");
  const baseEffectiveFrom = monthDate(effectiveMatches[0][1], effectiveMatches[0][2], now);
  if (previous && baseEffectiveFrom < previous.baseEffectiveFrom) throw new TariffSourceError("source_date_regression");

  const tables = Array.from(clean.matchAll(/<table\b[^>]*>[\s\S]*?<\/table\s*>/gi), match => match[0]);
  const candidates = tables.filter(table => {
    const headings = Array.from(table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th\s*>/gi), match => htmlText(match[1])).join(" ");
    return /(?:class|tariff)/i.test(headings) && /energy.*kwh/i.test(headings) && /demand.*kva/i.test(headings);
  });
  if (candidates.length !== 1) throw new TariffSourceError("tariff_table_missing_or_ambiguous");
  const rows = tableRows(candidates[0]);
  const rates = CODES.map(code => {
    const matches = rows.filter(row => new RegExp(`^${code}\\b`, "i").test(row[0] ?? ""));
    if (matches.length !== 1 || matches[0].length !== 3) throw new TariffSourceError("customer_class_missing_or_ambiguous");
    const [, energy, demand] = matches[0];
    const tou = /^(?:Regular|Day)\s*:\s*([\d.,]+)\s+(?:TOU|Off[- ]Peak)\s*:\s*([\d.,]+)$/i.exec(energy);
    const regular = tou ? amount(tou[1]) : amount(energy);
    const offPeak = tou ? amount(tou[2]) : regular;
    if (regular <= 0 || offPeak <= 0 || offPeak > regular || regular > 100_000) throw new TariffSourceError("energy_rate_invalid");
    if (["SC3", "CI1", "CI2", "CI3"].includes(code) !== Boolean(tou)) throw new TariffSourceError("time_of_use_missing_or_unexpected");
    const demandMinor = /^(?:n\/a|none|-)$/i.test(demand) ? 0 : amount(demand);
    return { regular, offPeak, demandMinor, tou: Boolean(tou) };
  });

  // Base updates do not imply new monthly charges. Preserve their actual dated provenance.
  let surcharges = previous?.profiles[0].structure.surcharges ?? APPROVED_REGIONAL_TARIFFS[0].structure.surcharges!;
  let surchargesEffectiveFrom = previous?.surchargesEffectiveFrom ?? KPLC_STANDARD_SURCHARGES_EFFECTIVE_FROM;
  let monthlyUpdated = false;
  const monthlyTables = tables.filter(table => /monthly (?:bill adjustments|surcharges)/i.test(htmlText(table.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i)?.[1] ?? "")));
  if (monthlyTables.length > 1) throw new TariffSourceError("monthly_table_ambiguous");
  if (monthlyTables.length === 1) {
    const monthlyText = htmlText(monthlyTables[0]);
    const date = /monthly (?:bill adjustments|surcharges)\s*[-:]?\s*([A-Za-z]+)\s+(20\d{2})/i.exec(monthlyText);
    if (!date) throw new TariffSourceError("monthly_date_missing");
    const period = monthDate(date[1], date[2], now);
    if (period < surchargesEffectiveFrom) throw new TariffSourceError("monthly_date_regression");
    const monthlyRows = tableRows(monthlyTables[0]);
    const get = (code: string, unit: RegExp, fractional = false) => {
      const found = monthlyRows.filter(row => row[0]?.toUpperCase() === code);
      if (found.length !== 1 || found[0].length !== 3 || !unit.test(found[0][2])) throw new TariffSourceError("monthly_charge_missing_or_invalid");
      return amount(found[0][1], fractional);
    };
    surcharges = tariffSurchargesSchema.parse({
      fccPerKwhMinor: get("FCC", /^(KES|KSh)\s*\/\s*kWh$/i),
      ferfaPerKwhMinor: get("FERFA", /^(KES|KSh)\s*\/\s*kWh$/i),
      infaPerKwhMinor: get("INFA", /^(KES|KSh)\s*\/\s*kWh$/i),
      ercPerKwhMinor: get("ERC", /^(KES|KSh)\s*\/\s*kWh$/i),
      warmaPerKwhMinor: get("WARMA", /^(KES|KSh)\s*\/\s*kWh$/i, true),
      repPercent: get("REP", /^%$/) / 100, vatPercent: get("VAT", /^%$/) / 100,
    });
    surchargesEffectiveFrom = period;
    monthlyUpdated = true;
  } else if (monthly) {
    // Monthly charges now live on the /historic page. ERC, REP and VAT are
    // statutory and stay as they were; the four monthly charges move.
    if (monthly.period < surchargesEffectiveFrom) throw new TariffSourceError("monthly_date_regression");
    surcharges = tariffSurchargesSchema.parse({
      ...surcharges,
      fccPerKwhMinor: monthly.fccPerKwhMinor,
      ferfaPerKwhMinor: monthly.ferfaPerKwhMinor,
      infaPerKwhMinor: monthly.infaPerKwhMinor,
      warmaPerKwhMinor: monthly.warmaPerKwhMinor,
    });
    surchargesEffectiveFrom = monthly.period;
    monthlyUpdated = true;
  }
  const profiles = APPROVED_REGIONAL_TARIFFS.map((profile, index) => {
    const rate = rates[index];
    return reviewedTariffProfileSchema.parse({ ...profile, approvalStatus: "trusted_source", effectiveFrom: baseEffectiveFrom,
      lastReviewed: now.toISOString().slice(0, 10), sourceTitle: "StimaTracker automatically verified KPLC base schedule",
      structure: { ...profile.structure, surcharges,
        demandChargeMinorPerKwMonth: rate.demandMinor,
        energyWindows: rate.tou ? [
          { startHour: 0, endHour: 6, pricePerKwhMinor: rate.offPeak },
          { startHour: 6, endHour: 22, pricePerKwhMinor: rate.regular },
          { startHour: 22, endHour: 24, pricePerKwhMinor: rate.offPeak },
        ] : [{ startHour: 0, endHour: 24, pricePerKwhMinor: rate.regular }],
      },
    });
  });
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  return kplcSnapshotSchema.parse({ schemaVersion: 1, capturedAt: now.toISOString(), baseEffectiveFrom,
    surchargesEffectiveFrom, monthlyUpdated, sourceHash: hash(text),
    ratesHash: ratesHash({ baseEffectiveFrom, surchargesEffectiveFrom, profiles }), profiles });
}
