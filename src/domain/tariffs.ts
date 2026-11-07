import { z } from "zod";

const windowSchema = z.object({
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  pricePerKwhMinor: z.number().int().min(0),
});

export const tariffSurchargesSchema = z.object({
  fccPerKwhMinor: z.number().int().min(0),
  ferfaPerKwhMinor: z.number().int().min(0),
  infaPerKwhMinor: z.number().int().min(0),
  ercPerKwhMinor: z.number().int().min(0),
  warmaPerKwhMinor: z.number().min(0),
  repPercent: z.number().min(0).max(100),
  vatPercent: z.number().min(0).max(100),
});

export type TariffSurcharges = z.infer<typeof tariffSurchargesSchema>;

export const reviewedTariffProfileSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  version: z.number().int().positive(),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  utility: z.string().min(1),
  customerClass: z.string().min(1),
  currency: z.string().regex(/^[A-Z]{3}$/),
  effectiveFrom: z.iso.date(),
  effectiveTo: z.iso.date().nullable(),
  sourceTitle: z.string().min(1),
  sourceUrl: z.url(),
  lastReviewed: z.iso.date(),
  approvalStatus: z.enum(["reviewed", "trusted_source"]),
  structure: z.object({
    energyWindows: z.array(windowSchema).min(1),
    fixedChargeMinorPerMonth: z.number().int().min(0).default(0),
    demandChargeMinorPerKwMonth: z.number().int().min(0).default(0),
    taxFrac: z.number().min(0).max(1).default(0),
    exportPricePerKwhMinor: z.number().int().min(0).nullable(),
    surcharges: tariffSurchargesSchema.optional(),
  }),
}).superRefine((profile, ctx) => {
  const coverage = new Array(24).fill(0) as number[];
  for (const window of profile.structure.energyWindows) {
    if (window.endHour <= window.startHour) {
      ctx.addIssue({ code: "custom", message: "Tariff windows cannot wrap midnight; split them at midnight." });
      continue;
    }
    for (let hour = window.startHour; hour < window.endHour; hour += 1) coverage[hour] += 1;
  }
  if (coverage.some((count) => count !== 1)) {
    ctx.addIssue({ code: "custom", message: "Energy windows must cover every hour exactly once." });
  }
  if (profile.effectiveTo && profile.effectiveTo < profile.effectiveFrom) {
    ctx.addIssue({ code: "custom", message: "effectiveTo cannot precede effectiveFrom." });
  }
});

export type ReviewedTariffProfile = z.infer<typeof reviewedTariffProfileSchema>;

export function validateReviewedTariffImport(value: unknown): ReviewedTariffProfile {
  return reviewedTariffProfileSchema.parse(value);
}

/**
 * Verified Kenya Power monthly pass-through surcharges and statutory levies
 * from August 2026 commercial e-mobility utility invoices and StimaTracker:
 * - Fuel Cost Charge (FCC): 3.51 KES/kWh (351 minor units)
 * - Forex Adjustment (FERFA): 1.1777 KES/kWh (118 minor units)
 * - Inflation Adjustment (INFA): 0.48 KES/kWh (48 minor units)
 * - ERC Levy: 0.08 KES/kWh (8 minor units)
 * - Rural Electrification Programme (REP) Levy: 5% of base energy charge
 * - Water Resources Authority (WARMA/WRA) Levy: 0.015 KES/kWh (~1.5 minor units)
 * - VAT: 16% on electrical energy and FCC
 */
export const KPLC_STANDARD_SURCHARGES: TariffSurcharges = {
  fccPerKwhMinor: 351,
  ferfaPerKwhMinor: 118,
  infaPerKwhMinor: 48,
  ercPerKwhMinor: 8,
  warmaPerKwhMinor: 1.5,
  repPercent: 5,
  vatPercent: 16,
};

export interface AllInRateLine {
  id: "base" | "fcc" | "ferfa" | "infa" | "erc" | "warma" | "rep" | "vat";
  label: string;
  /** Per kWh, in major units (KES), unrounded. */
  perKwhMajor: number;
}

/**
 * The parts of a KPLC billed unit, in the order a bill lists them: the base
 * energy rate, Fuel Cost Charge, forex and inflation adjustments, the ERC and
 * water levies, the REP levy (a share of the base rate) and VAT (on energy
 * plus fuel cost).
 */
export function allInRateBreakdown(
  baseRateMinor: number,
  surcharges: TariffSurcharges = KPLC_STANDARD_SURCHARGES,
): AllInRateLine[] {
  const baseMajor = baseRateMinor / 100;
  const fccMajor = surcharges.fccPerKwhMinor / 100;
  return [
    { id: "base", label: "Energy charge", perKwhMajor: baseMajor },
    { id: "fcc", label: "Fuel cost charge", perKwhMajor: fccMajor },
    { id: "ferfa", label: "Forex adjustment (FERFA)", perKwhMajor: surcharges.ferfaPerKwhMinor / 100 },
    { id: "infa", label: "Inflation adjustment", perKwhMajor: surcharges.infaPerKwhMinor / 100 },
    { id: "erc", label: "ERC levy", perKwhMajor: surcharges.ercPerKwhMinor / 100 },
    { id: "warma", label: "Water levy (WARMA)", perKwhMajor: surcharges.warmaPerKwhMinor / 100 },
    { id: "rep", label: `Rural electrification levy (${surcharges.repPercent}% of energy)`, perKwhMajor: baseMajor * (surcharges.repPercent / 100) },
    { id: "vat", label: `VAT (${surcharges.vatPercent}% of energy and fuel)`, perKwhMajor: (baseMajor + fccMajor) * (surcharges.vatPercent / 100) },
  ];
}

/**
 * Calculates the all-in billed rate per kWh (in minor units) accounting for
 * the base energy rate, Fuel Cost Charge, statutory levies (FERFA, INFA, ERC, REP, WARMA),
 * and 16% VAT.
 */
export function computeAllInRate(
  baseRateMinor: number,
  surcharges: TariffSurcharges = KPLC_STANDARD_SURCHARGES,
): number {
  const allInMajor = allInRateBreakdown(baseRateMinor, surcharges).reduce((sum, line) => sum + line.perKwhMajor, 0);
  return Math.round(allInMajor * 100);
}

/**
 * Kenya Power E-Mobility Tariff (Base Energy TOU Schedule)
 * Verified from August 2026 commercial e-mobility utility invoice and StimaTracker:
 * - High Rate (Day/Peak, 06:00 - 22:00): 16.00 KES/kWh
 * - Low Rate (Night/Off-Peak, 22:00 - 06:00): 8.00 KES/kWh (50% TOU discount)
 * - Demand charge: 0 KES (No demand charges for dedicated E-Mobility connections)
 */
export const EPRA_KPLC_EMOBILITY_TOU: ReviewedTariffProfile = {
  slug: "kplc-emobility-tou",
  version: 2,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "E-Mobility (EM) - Base Energy",
  currency: "KES",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  sourceTitle: "Kenya Power E-Mobility Tariff (Commercial EV Fleet Schedule & StimaTracker)",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-09-14",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 6, pricePerKwhMinor: 800 },
      { startHour: 6, endHour: 22, pricePerKwhMinor: 1600 },
      { startHour: 22, endHour: 24, pricePerKwhMinor: 800 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/**
 * Kenya Power E-Mobility Tariff (All-In Billed Effective Rates)
 * Includes Base Energy TOU + Fuel Cost Charge (3.51 KES) + Levies + 16% VAT:
 * - High Rate (Peak All-In): 25.19 KES/kWh
 * - Low Rate (Off-Peak All-In): 15.51 KES/kWh
 * - Effective Blended Rate across balanced fleet cycle: 20.43 KES/kWh (matching commercial EV bill)
 */
export const EPRA_KPLC_EMOBILITY_ALL_IN: ReviewedTariffProfile = {
  slug: "kplc-emobility-all-in",
  version: 2,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "E-Mobility (EM) - All-In Billed",
  currency: "KES",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  sourceTitle: "Kenya Power E-Mobility All-In Billed Rate (Commercial EV Fleet Schedule)",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-09-14",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 6, pricePerKwhMinor: 1551 },
      { startHour: 6, endHour: 22, pricePerKwhMinor: 2519 },
      { startHour: 22, endHour: 24, pricePerKwhMinor: 1551 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/** Aliased for backwards compatibility */
export const EPRA_KPLC_EMOBILITY_SPECIAL: ReviewedTariffProfile = EPRA_KPLC_EMOBILITY_TOU;

/**
 * Kenya Power E-Mobility Flat Station Tariff (17.00 KES/kWh)
 */
export const EPRA_KPLC_EMOBILITY_STATION: ReviewedTariffProfile = {
  slug: "kplc-emobility-station",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "E-Mobility Charging Station (Flat 17 KES)",
  currency: "KES",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  sourceTitle: "EPRA KPLC Dedicated E-Mobility Tariff (Flat 17 KES/kWh)",
  sourceUrl: "https://www.epra.go.ke/e-mobility-tariff/",
  lastReviewed: "2026-09-14",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 24, pricePerKwhMinor: 1700 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/**
 * Commercial & Industrial 1 (CI1, 415 V) - Sourced from StimaTracker & EPRA Gazetted Tariff
 * Regular: 13.44 KES/kWh, TOU Off-Peak: 6.72 KES/kWh, Demand Charge: 1,100 KES/kVA
 */
export const EPRA_KPLC_CI1_TOU: ReviewedTariffProfile = {
  slug: "kplc-ci1-tou",
  version: 3,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Commercial 1 (CI1, 415 V)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "EPRA Retail Electricity Tariff Schedule - CI1 415V (StimaTracker)",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 6, pricePerKwhMinor: 672 },
      { startHour: 6, endHour: 22, pricePerKwhMinor: 1344 },
      { startHour: 22, endHour: 24, pricePerKwhMinor: 672 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 110000,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/**
 * Commercial 2 (CI2, 11 kV) - Sourced from StimaTracker & EPRA Gazetted Tariff
 * Regular: 12.16 KES/kWh, TOU Off-Peak: 6.08 KES/kWh, Demand Charge: 700 KES/kVA
 */
export const EPRA_KPLC_CI2_TOU: ReviewedTariffProfile = {
  slug: "kplc-ci2-tou",
  version: 2,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Commercial 2 (CI2, 11 kV)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "EPRA Retail Electricity Tariff Schedule - CI2 11kV (StimaTracker)",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 6, pricePerKwhMinor: 608 },
      { startHour: 6, endHour: 22, pricePerKwhMinor: 1216 },
      { startHour: 22, endHour: 24, pricePerKwhMinor: 608 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 70000,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/** Commercial & Industrial 3 (CI3, 33 kV): 11.68 regular, 5.84 TOU, 370 KES/kVA. */
export const EPRA_KPLC_CI3_TOU: ReviewedTariffProfile = {
  slug: "kplc-ci3-tou",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Commercial 3 (CI3, 33 kV)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "StimaTracker current KPLC tariff schedule - CI3 33kV",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 6, pricePerKwhMinor: 584 },
      { startHour: 6, endHour: 22, pricePerKwhMinor: 1168 },
      { startHour: 22, endHour: 24, pricePerKwhMinor: 584 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 37000,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/** Domestic lifeline tariff for average monthly consumption from 0 to 30 kWh. */
export const EPRA_KPLC_DC_LIFELINE: ReviewedTariffProfile = {
  slug: "kplc-dc-lifeline",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Domestic Lifeline (DC, 0-30 kWh, 240 V)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "StimaTracker current KPLC tariff schedule - DC Lifeline",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [{ startHour: 0, endHour: 24, pricePerKwhMinor: 1214 }],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/** Domestic lifeline tariff for average monthly consumption from 31 to 100 kWh. */
export const EPRA_KPLC_DC1: ReviewedTariffProfile = {
  slug: "kplc-dc1",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Domestic Lifeline (DC1, 31-100 kWh, 240 V)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "StimaTracker current KPLC tariff schedule - DC1",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [{ startHour: 0, endHour: 24, pricePerKwhMinor: 1650 }],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/** Small Commercial 1 tariff for average monthly consumption from 0 to 30 kWh. */
export const EPRA_KPLC_SC1: ReviewedTariffProfile = {
  slug: "kplc-sc1",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Small Commercial 1 (SC1, 0-30 kWh, 240 V)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "StimaTracker current KPLC tariff schedule - SC1",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [{ startHour: 0, endHour: 24, pricePerKwhMinor: 1228 }],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/** Small Commercial 2 tariff for average monthly consumption from 31 to 100 kWh. */
export const EPRA_KPLC_SC2: ReviewedTariffProfile = {
  slug: "kplc-sc2",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Small Commercial 2 (SC2, 31-100 kWh, 240 V)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "StimaTracker current KPLC tariff schedule - SC2",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [{ startHour: 0, endHour: 24, pricePerKwhMinor: 1630 }],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/**
 * Small Commercial 3 (SC3, 240 V, >100 kWh) - Sourced from StimaTracker & EPRA Gazetted Tariff
 * Regular: 19.00 KES/kWh, TOU Off-Peak: 9.50 KES/kWh, Demand Charge: 0
 */
export const EPRA_KPLC_SC3_TOU: ReviewedTariffProfile = {
  slug: "kplc-sc3-tou",
  version: 2,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Small Commercial 3 (SC3, 240 V)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "EPRA Retail Electricity Tariff Schedule - SC3 (StimaTracker)",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 6, pricePerKwhMinor: 950 },
      { startHour: 6, endHour: 22, pricePerKwhMinor: 1900 },
      { startHour: 22, endHour: 24, pricePerKwhMinor: 950 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

/**
 * Domestic 2 (DC2, >100 kWh) - Sourced from StimaTracker & EPRA Gazetted Tariff
 * Flat: 18.57 KES/kWh, Demand Charge: 0
 */
export const EPRA_KPLC_DC2: ReviewedTariffProfile = {
  slug: "kplc-dc2",
  version: 2,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Domestic & Water Heating (DC2 / IT, >100 kWh)",
  currency: "KES",
  effectiveFrom: "2025-07-01",
  effectiveTo: null,
  sourceTitle: "EPRA Retail Electricity Tariff Schedule - DC2 (StimaTracker)",
  sourceUrl: "https://www.stimatracker.com/",
  lastReviewed: "2026-10-07",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 24, pricePerKwhMinor: 1857 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
    surcharges: KPLC_STANDARD_SURCHARGES,
  },
};

export const EPRA_KPLC_SMALL_COMMERCIAL: ReviewedTariffProfile = {
  slug: "kplc-small-commercial",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Small Commercial (SC)",
  currency: "KES",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  sourceTitle: "EPRA Retail Electricity Tariff Schedule (Small Commercial)",
  sourceUrl: "https://www.epra.go.ke/electricity-tariffs/",
  lastReviewed: "2026-09-14",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 24, pricePerKwhMinor: 2350 },
    ],
    fixedChargeMinorPerMonth: 20000,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
  },
};

export const APPROVED_REGIONAL_TARIFFS: readonly ReviewedTariffProfile[] = [
  EPRA_KPLC_DC_LIFELINE,
  EPRA_KPLC_DC1,
  EPRA_KPLC_DC2,
  EPRA_KPLC_SC1,
  EPRA_KPLC_SC2,
  EPRA_KPLC_SC3_TOU,
  EPRA_KPLC_CI1_TOU,
  EPRA_KPLC_CI2_TOU,
  EPRA_KPLC_CI3_TOU,
] as const;

export function getApprovedTariffBySlug(slug: string): ReviewedTariffProfile | undefined {
  if (slug === "kplc-emobility-special") return EPRA_KPLC_EMOBILITY_TOU;
  return APPROVED_REGIONAL_TARIFFS.find((t) => t.slug === slug) ?? [
    EPRA_KPLC_EMOBILITY_TOU,
    EPRA_KPLC_EMOBILITY_ALL_IN,
    EPRA_KPLC_EMOBILITY_STATION,
    EPRA_KPLC_SMALL_COMMERCIAL,
  ].find((t) => t.slug === slug);
}

export function getApprovedTariffsForCountry(countryCode: string): readonly ReviewedTariffProfile[] {
  return APPROVED_REGIONAL_TARIFFS.filter((t) => t.countryCode === countryCode);
}

