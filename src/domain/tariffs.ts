import { z } from "zod";

const windowSchema = z.object({
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  pricePerKwhMinor: z.number().int().min(0),
});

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
  approvalStatus: z.literal("reviewed"),
  structure: z.object({
    energyWindows: z.array(windowSchema).min(1),
    fixedChargeMinorPerMonth: z.number().int().min(0).default(0),
    demandChargeMinorPerKwMonth: z.number().int().min(0).default(0),
    taxFrac: z.number().min(0).max(1).default(0),
    exportPricePerKwhMinor: z.number().int().min(0).nullable(),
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
 * Approved production tariff schedules for Kenya, sourced directly from
 * EPRA (Energy and Petroleum Regulatory Authority) Gazette Notices.
 */
export const EPRA_KPLC_CI1_TOU: ReviewedTariffProfile = {
  slug: "kplc-ci1-tou",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "Commercial & Industrial (CI1)",
  currency: "KES",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  sourceTitle: "EPRA Retail Electricity Tariff Schedule (CI1 Time-of-Use)",
  sourceUrl: "https://www.epra.go.ke/electricity-tariffs/",
  lastReviewed: "2026-09-14",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 6, pricePerKwhMinor: 1025 },
      { startHour: 6, endHour: 22, pricePerKwhMinor: 2050 },
      { startHour: 22, endHour: 24, pricePerKwhMinor: 1025 },
    ],
    fixedChargeMinorPerMonth: 250000,
    demandChargeMinorPerKwMonth: 80000,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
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

export const EPRA_KPLC_EMOBILITY_SPECIAL: ReviewedTariffProfile = {
  slug: "kplc-emobility-special",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "E-Mobility Charging Station (TOU)",
  currency: "KES",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  sourceTitle: "EPRA E-Mobility Special Tariff Framework (Time-of-Use)",
  sourceUrl: "https://www.epra.go.ke/e-mobility-tariff/",
  lastReviewed: "2026-09-14",
  approvalStatus: "reviewed",
  structure: {
    energyWindows: [
      { startHour: 0, endHour: 6, pricePerKwhMinor: 1600 },
      { startHour: 6, endHour: 24, pricePerKwhMinor: 2000 },
    ],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
  },
};

/**
 * Kenya Power E-Mobility Special Tariff (KSh 17.00/kWh)
 * Sourced from EPRA / KPLC E-Mobility Gazette Framework for dedicated EV charging
 * stations consuming between 200 and 15,000 kWh per month (approx. 22% discount vs standard domestic).
 */
export const EPRA_KPLC_EMOBILITY_STATION: ReviewedTariffProfile = {
  slug: "kplc-emobility-station",
  version: 1,
  countryCode: "KE",
  utility: "Kenya Power (KPLC)",
  customerClass: "E-Mobility Charging Station (Flat)",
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
  },
};

export const APPROVED_REGIONAL_TARIFFS: readonly ReviewedTariffProfile[] = [
  EPRA_KPLC_CI1_TOU,
  EPRA_KPLC_SMALL_COMMERCIAL,
  EPRA_KPLC_EMOBILITY_SPECIAL,
  EPRA_KPLC_EMOBILITY_STATION,
] as const;

export function getApprovedTariffBySlug(slug: string): ReviewedTariffProfile | undefined {
  return APPROVED_REGIONAL_TARIFFS.find((t) => t.slug === slug);
}

export function getApprovedTariffsForCountry(countryCode: string): readonly ReviewedTariffProfile[] {
  return APPROVED_REGIONAL_TARIFFS.filter((t) => t.countryCode === countryCode);
}

