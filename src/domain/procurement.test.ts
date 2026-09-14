import { describe, expect, it } from "vitest";
import {
  normalizeQuote,
  rankNormalizedQuotes,
  type RfqLine,
  type SupplierQuote,
} from "./procurement";

describe("normalizeQuote & Supply Chain Resilience", () => {
  const rfqLines: RfqLine[] = [
    {
      id: "line-inverter-01",
      category: "inverter",
      description: "50 kW Hybrid Inverter",
      quantity: 2,
      unit: "pcs",
      requiredSpecifications: { powerKw: "50", type: "hybrid" },
      approvedAlternatives: [],
    },
  ];

  const localQuote: SupplierQuote = {
    id: "a1b2c3d4-e5f6-4a8b-8c0d-1e2f3a4b5c6d",
    rfqId: "b2c3d4e5-f6a7-4b9c-8d1e-2f3a4b5c6d7e",
    supplierId: "supplier-nairobi-local",
    currency: "KES",
    validUntil: "2026-12-31",
    leadTimeDays: 3,
    warrantyYears: 5,
    sourcingOrigin: "local-warehouse",
    lines: [
      {
        rfqLineId: "line-inverter-01",
        offeredModel: "Deye SUN-50K-SG01HP3",
        quantity: 2,
        unitPriceMinor: 85000000, // 850,000 KES
        specifications: { powerKw: "50", type: "hybrid" },
        deviationNotes: "",
      },
    ],
  };

  const importQuote: SupplierQuote = {
    id: "c3d4e5f6-a7b8-4c0d-8e2f-3a4b5c6d7e8f",
    rfqId: "b2c3d4e5-f6a7-4b9c-8d1e-2f3a4b5c6d7e",
    supplierId: "supplier-shenzhen-direct",
    currency: "KES",
    validUntil: "2026-12-31",
    leadTimeDays: 60,
    warrantyYears: 10,
    sourcingOrigin: "international-freight",
    lines: [
      {
        rfqLineId: "line-inverter-01",
        offeredModel: "BYD Battery-Box Commercial",
        quantity: 2,
        unitPriceMinor: 75000000, // 750,000 KES (cheaper unit cost, longer lead time)
        specifications: { powerKw: "50", type: "hybrid" },
        deviationNotes: "",
      },
    ],
  };


  it("normalizes a local quote with low supply chain risk and minimal buffer", () => {
    const normalized = normalizeQuote(localQuote, rfqLines, 1.0);
    expect(normalized.technicallyCompliant).toBe(true);
    expect(normalized.sourcingOrigin).toBe("local-warehouse");
    expect(normalized.supplyChainRiskLevel).toBe("low");
    expect(normalized.recommendedBufferDays).toBe(3);
  });

  it("flags elevated supply chain risk and recommends a larger buffer for overseas freight", () => {
    const normalized = normalizeQuote(importQuote, rfqLines, 1.0);
    expect(normalized.technicallyCompliant).toBe(true);
    expect(normalized.sourcingOrigin).toBe("international-freight");
    expect(normalized.supplyChainRiskLevel).toBe("elevated");
    expect(normalized.recommendedBufferDays).toBe(14); // 60 * 0.2 = 12, clamped to min 14 days
  });

  it("ranks normalized quotes balancing price, compliance, and lead time", () => {
    const nLocal = normalizeQuote(localQuote, rfqLines, 1.0);
    const nImport = normalizeQuote(importQuote, rfqLines, 1.0);
    const ranked = rankNormalizedQuotes([nLocal, nImport]);
    // importQuote has lower totalMinor (150M vs 170M) and both compliant
    expect(ranked[0]?.supplierId).toBe("supplier-shenzhen-direct");
  });
});
