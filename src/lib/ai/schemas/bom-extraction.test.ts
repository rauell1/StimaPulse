import { describe, expect, it } from "vitest";
import { validateExtractionEvidence, supplierPriceListSchema } from "./bom-extraction";

describe("structured extraction evidence", () => {
  const candidate = supplierPriceListSchema.parse({
    supplierName: "Example Solar",
    effectiveDate: null,
    evidence: { page: 1, quote: "Example Solar" },
    items: [{
      sku: "INV-5K",
      brand: "Example",
      category: "inverter",
      ratedPowerW: 5000,
      voltageV: 48,
      unitPriceKES: 120000,
      currency: "KES",
      effectiveDate: null,
      evidence: { page: 2, quote: "INV-5K Example 5000 W 48 V KES 120000" },
    }],
    warnings: [],
  });

  it("accepts candidates whose numeric fields and evidence quotes are present in the source", () => {
    expect(validateExtractionEvidence(candidate, [
      { page: 1, text: "Example Solar" },
      { page: 2, text: "INV-5K Example 5000 W 48 V KES 120000" },
    ])).toEqual(candidate);
  });

  it("rejects numeric values not supported by the quote, substring spoofing, and quotes absent from the source", () => {
    const unsupported = structuredClone(candidate);
    unsupported.items[0].unitPriceKES = 125000;
    expect(() => validateExtractionEvidence(unsupported, "Example Solar INV-5K Example 5000 W 48 V KES 120000")).toThrow(/unitPriceKES/);
    const spoofedSubstring = structuredClone(candidate);
    spoofedSubstring.items[0].unitPriceKES = 120;
    expect(() => validateExtractionEvidence(spoofedSubstring, "Example Solar INV-5K Example 5000 W 48 V KES 120000")).toThrow(/unitPriceKES/);
    expect(() => validateExtractionEvidence(candidate, "different document content")).toThrow(/does not match/);
  });

  it("rejects an evidence quote attributed to the wrong page", () => {
    expect(() => validateExtractionEvidence(candidate, [
      { page: 1, text: "Example Solar INV-5K Example 5000 W 48 V KES 120000" },
      { page: 2, text: "unrelated footer" },
    ])).toThrow(/stated source page/);
  });
});
