import { describe, expect, it } from "vitest";
import { defaultDraft, draftToPreviewInputs, toMinor } from "./plan-draft";
import { previewInputsSchema } from "@/domain/schema";
import { runPreview } from "@/domain/engine";

describe("toMinor", () => {
  it("converts with the ISO 4217 exponent", () => {
    expect(toMinor(25.5, 2)).toBe(2550);
    expect(toMinor(1500, 0)).toBe(1500); // RWF/UGX style
  });
});

describe("draftToPreviewInputs", () => {
  it("produces contract-valid inputs from the defaults", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    expect(() => previewInputsSchema.parse(inputs)).not.toThrow();
  });

  it("persists the exact versioned equipment and BOM selection", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    const parsed = previewInputsSchema.parse(inputs);
    const snapshot = parsed.engineeringSizing;
    expect(snapshot).toBeDefined();
    expect(snapshot?.catalogVersion).toBe(inputs.regionalDataVersions.equipmentCatalog);
    expect(snapshot?.pv.panel.id).toBeTruthy();
    expect(snapshot?.inverter.product.id).toBeTruthy();
    expect(snapshot?.bom.lineItems.length).toBeGreaterThan(10);
    expect(snapshot?.bom.subtotal).toBe(snapshot?.cost.preVat);
  });

  it("runs end-to-end through the engine", () => {
    const draft = defaultDraft();
    draft.offPeakPriceMajor = 25;
    draft.peakPriceMajor = 35;
    draft.capexMajor = 1_200_000;
    const result = runPreview(draftToPreviewInputs(draft));
    expect(result.metadata.authority).toBe("preview");
    expect(result.dispatch.loadKwhDay).toBeCloseTo(30, 6);
  });

  it("uses the market's currency and minor-unit exponent", () => {
    const draft = defaultDraft();
    draft.countryCode = "UG"; // zero-decimal currency
    draft.offPeakPriceMajor = 800;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.site.currency).toBe("UGX");
    expect(inputs.tariff.windows[0].pricePerKwhMinor).toBe(800);
  });

  it("builds a full-day flat tariff when no peak premium is set", () => {
    const draft = defaultDraft();
    draft.offPeakPriceMajor = 20;
    draft.peakPriceMajor = 0;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.tariff.windows).toHaveLength(1);
  });

  it("maps EV entries to a flexible day session and a fixed evening session", () => {
    const draft = defaultDraft();
    draft.evChargerCount = 2;
    draft.evDaytimeFlexibleKwh = 20;
    draft.evEveningKwh = 15;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.ev.sessions).toHaveLength(2);
    expect(inputs.ev.sessions[0].flexible).toBe(true);
    expect(inputs.ev.sessions[1].flexible).toBe(false);
  });

  it("never invents a tariff: default prices are zero", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    expect(inputs.tariff.windows.every((w) => w.pricePerKwhMinor === 0)).toBe(true);
  });
});
