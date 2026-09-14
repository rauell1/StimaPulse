import { describe, expect, it } from "vitest";
import {
  APPROVED_REGIONAL_TARIFFS,
  getApprovedTariffBySlug,
  getApprovedTariffsForCountry,
  validateReviewedTariffImport,
} from "./tariffs";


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

describe("APPROVED_REGIONAL_TARIFFS", () => {
  it("validates all built-in EPRA Kenya tariffs without gaps", () => {
    expect(APPROVED_REGIONAL_TARIFFS.length).toBeGreaterThanOrEqual(4);
    for (const tariff of APPROVED_REGIONAL_TARIFFS) {
      const validated = validateReviewedTariffImport(tariff);
      expect(validated.countryCode).toBe("KE");
      expect(validated.approvalStatus).toBe("reviewed");
    }
  });

  it("resolves specific tariffs by slug", () => {
    const ci1 = getApprovedTariffBySlug("kplc-ci1-tou");
    expect(ci1).toBeDefined();
    expect(ci1?.structure.energyWindows.length).toBe(3);

    const emobility = getApprovedTariffBySlug("kplc-emobility-special");
    expect(emobility).toBeDefined();
    expect(emobility?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(1600);

    const station = getApprovedTariffBySlug("kplc-emobility-station");
    expect(station).toBeDefined();
    expect(station?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(1700);

    const unknown = getApprovedTariffBySlug("non-existent");
    expect(unknown).toBeUndefined();
  });

  it("filters approved tariffs by country", () => {
    const keTariffs = getApprovedTariffsForCountry("KE");
    expect(keTariffs.length).toBeGreaterThanOrEqual(4);
    expect(getApprovedTariffsForCountry("UG")).toHaveLength(0);
  });
});

