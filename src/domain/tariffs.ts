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
