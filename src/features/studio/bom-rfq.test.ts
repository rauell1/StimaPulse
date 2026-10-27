import { describe, expect, it } from "vitest";
import { normalizeQuote } from "@/domain/procurement";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { bomToRfqLines } from "./bom-rfq";

describe("bill of materials to tender lines", () => {
  const sizing = sizeSystem({ ...DEFAULT_SIZING_REQUEST, evConcurrentKw: 14, evChargerCount: 2, evChargerPowerKw: 7 });

  it("maps equipment to tender categories with the ratings a bid must match", () => {
    const lines = bomToRfqLines(sizing);
    const panelLine = lines.find(line => line.category === "module")!;
    expect(panelLine.quantity).toBe(sizing.pv.panelCount);
    expect(panelLine.requiredSpecifications.ratedPowerW).toBe(String(sizing.pv.panel.watts));
    expect(lines.find(line => line.category === "inverter")!.requiredSpecifications.phase).toBe(sizing.inverter.product.phase);
    expect(lines.find(line => line.category === "battery")!.quantity).toBe(sizing.battery.modules);
    expect(lines.find(line => line.category === "charger")!.quantity).toBe(2);
    expect(lines.filter(line => line.category === "cable").every(line => line.requiredSpecifications.crossSectionMm2)).toBe(true);
    expect(new Set(lines.map(line => line.id)).size).toBe(lines.length);
  });

  it("leaves installation services out unless asked", () => {
    expect(bomToRfqLines(sizing).some(line => line.category === "service")).toBe(false);
    expect(bomToRfqLines(sizing, { includeServices: true }).some(line => line.category === "service")).toBe(true);
  });

  it("produces lines the quote normalizer accepts and checks", () => {
    const lines = bomToRfqLines(sizing).slice(0, 2);
    const quote = normalizeQuote({
      id: crypto.randomUUID(), rfqId: crypto.randomUUID(), supplierId: "supplier", currency: "KES", validUntil: "2026-12-31", leadTimeDays: 5, warrantyYears: 10,
      lines: lines.map(line => ({ rfqLineId: line.id, offeredModel: "Offered", quantity: line.quantity, unitPriceMinor: 100, specifications: line.requiredSpecifications, deviationNotes: "" })),
    }, lines, 1);
    expect(quote.technicallyCompliant).toBe(true);
  });
});
