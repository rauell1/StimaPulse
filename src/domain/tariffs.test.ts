import { describe, expect, it } from "vitest";
import {
  APPROVED_REGIONAL_TARIFFS,
  computeAllInRate,
  getApprovedTariffBySlug,
  getApprovedTariffsForCountry,
  KPLC_STANDARD_SURCHARGES,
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

describe("computeAllInRate", () => {
  it("calculates accurate all-in rate for KPLC e-mobility high rate (16 KES/kWh)", () => {
    const allInPeak = computeAllInRate(1600, KPLC_STANDARD_SURCHARGES);
    // October 2026: 16.00 base + 3.22 FCC + 0.87 FERFA + 0.48 INFA + 0.08 ERC
    // + 0.01 WARMA + 0.80 REP (5% of base) + VAT 16% x (16.00 + 3.22 + 0.87)
    // = 3.2144 -> 24.6744 KES
    expect(allInPeak).toBe(2467);
  });

  it("calculates accurate all-in rate for KPLC e-mobility low rate (8 KES/kWh)", () => {
    const allInOffPeak = computeAllInRate(800, KPLC_STANDARD_SURCHARGES);
    // 8.00 + 3.22 + 0.87 + 0.48 + 0.08 + 0.01 + 0.40 REP
    // + VAT 16% x (8.00 + 3.22 + 0.87) = 1.9344 -> 14.9944 KES
    expect(allInOffPeak).toBe(1499);
  });
});

describe("APPROVED_REGIONAL_TARIFFS", () => {
  it("contains exactly the current StimaTracker KPLC customer classes", () => {
    expect(APPROVED_REGIONAL_TARIFFS.map((tariff) => tariff.slug)).toEqual([
      "kplc-dc-lifeline",
      "kplc-dc1",
      "kplc-dc2",
      "kplc-sc1",
      "kplc-sc2",
      "kplc-sc3-tou",
      "kplc-ci1-tou",
      "kplc-ci2-tou",
      "kplc-ci3-tou",
    ]);
    for (const tariff of APPROVED_REGIONAL_TARIFFS) {
      const validated = validateReviewedTariffImport(tariff);
      expect(validated.countryCode).toBe("KE");
      expect(validated.approvalStatus).toBe("reviewed");
      expect(validated.effectiveFrom).toBe("2025-07-01");
      expect(validated.lastReviewed).toBe("2026-10-07");
    }
  });

  it("resolves specific tariffs by slug", () => {
    const ci1 = getApprovedTariffBySlug("kplc-ci1-tou");
    expect(ci1).toBeDefined();
    expect(ci1?.structure.energyWindows.length).toBe(3);
    expect(ci1?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(672);
    expect(ci1?.structure.energyWindows[1]?.pricePerKwhMinor).toBe(1344);
    expect(ci1?.structure.demandChargeMinorPerKwMonth).toBe(110000);

    const ci2 = getApprovedTariffBySlug("kplc-ci2-tou");
    expect(ci2).toBeDefined();
    expect(ci2?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(608);
    expect(ci2?.structure.energyWindows[1]?.pricePerKwhMinor).toBe(1216);
    expect(ci2?.structure.demandChargeMinorPerKwMonth).toBe(70000);

    const sc3 = getApprovedTariffBySlug("kplc-sc3-tou");
    expect(sc3).toBeDefined();
    expect(sc3?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(950);
    expect(sc3?.structure.energyWindows[1]?.pricePerKwhMinor).toBe(1900);

    const dc2 = getApprovedTariffBySlug("kplc-dc2");
    expect(dc2).toBeDefined();
    expect(dc2?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(1857);

    expect(getApprovedTariffBySlug("kplc-dc-lifeline")?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(1214);
    expect(getApprovedTariffBySlug("kplc-dc1")?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(1650);
    expect(getApprovedTariffBySlug("kplc-sc1")?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(1228);
    expect(getApprovedTariffBySlug("kplc-sc2")?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(1630);

    const ci3 = getApprovedTariffBySlug("kplc-ci3-tou");
    expect(ci3?.structure.energyWindows[0]?.pricePerKwhMinor).toBe(584);
    expect(ci3?.structure.energyWindows[1]?.pricePerKwhMinor).toBe(1168);
    expect(ci3?.structure.demandChargeMinorPerKwMonth).toBe(37000);

    // Legacy slugs remain resolvable for existing saved assessments but are not advertised.
    expect(getApprovedTariffBySlug("kplc-emobility-tou")).toBeDefined();

    const unknown = getApprovedTariffBySlug("non-existent");
    expect(unknown).toBeUndefined();
  });

  it("filters approved tariffs by country", () => {
    const keTariffs = getApprovedTariffsForCountry("KE");
    expect(keTariffs).toHaveLength(9);
    expect(getApprovedTariffsForCountry("UG")).toHaveLength(0);
  });
});


describe("allInRateBreakdown", () => {
  it("lists every part of a billed unit and adds up to the all-in rate", async () => {
    const { allInRateBreakdown, computeAllInRate, KPLC_STANDARD_SURCHARGES } = await import("./tariffs");
    const lines = allInRateBreakdown(1600, KPLC_STANDARD_SURCHARGES);
    expect(lines.map(line => line.id)).toEqual(["base", "fcc", "ferfa", "infa", "erc", "warma", "rep", "vat"]);
    const total = lines.reduce((sum, line) => sum + line.perKwhMajor, 0);
    expect(Math.round(total * 100)).toBe(computeAllInRate(1600, KPLC_STANDARD_SURCHARGES));
    // VAT applies to the energy charge, FCC and FERFA (Kenya Power bill explanation).
    expect(lines.find(line => line.id === "vat")!.perKwhMajor).toBeCloseTo((16 + 3.22 + 0.87) * 0.16, 6);
    expect(lines.find(line => line.id === "rep")!.perKwhMajor).toBeCloseTo(16 * 0.05, 6);
  });
});
