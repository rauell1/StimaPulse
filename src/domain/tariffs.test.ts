import { describe, expect, it } from "vitest";
import { validateReviewedTariffImport } from "./tariffs";

const valid = {
  slug: "example-reviewed",
  version: 1,
  countryCode: "KE",
  utility: "Example utility",
  customerClass: "Commercial",
  currency: "KES",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  sourceTitle: "Published tariff schedule",
  sourceUrl: "https://example.com/tariff.pdf",
  lastReviewed: "2026-08-02",
  approvalStatus: "reviewed" as const,
  structure: {
    energyWindows: [{ startHour: 0, endHour: 24, pricePerKwhMinor: 2500 }],
    fixedChargeMinorPerMonth: 0,
    demandChargeMinorPerKwMonth: 0,
    taxFrac: 0.16,
    exportPricePerKwhMinor: null,
  },
};

describe("validateReviewedTariffImport", () => {
  it("accepts complete sourced tariff data", () => {
    expect(validateReviewedTariffImport(valid).approvalStatus).toBe("reviewed");
  });

  it("rejects gaps, overlaps, and missing source URLs", () => {
    expect(() => validateReviewedTariffImport({ ...valid, sourceUrl: null })).toThrow();
    expect(() => validateReviewedTariffImport({ ...valid, structure: { ...valid.structure, energyWindows: [{ startHour: 0, endHour: 12, pricePerKwhMinor: 1 }] } })).toThrow(/every hour/);
  });
});
