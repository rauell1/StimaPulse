import { describe, expect, it } from "vitest";
import { runPreview } from "@/domain/engine";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing";
import { defaultDraft, draftToPreviewInputs, planDraftSchema } from "./plan-draft";
import { buildThreeScenarioDrafts } from "./scenario-variants";

describe("buildThreeScenarioDrafts", () => {
  it("builds three valid, distinct design scenarios that simulate cleanly", () => {
    const base = planDraftSchema.parse(defaultDraft());
    base.offPeakPriceMajor = 18;
    base.peakPriceMajor = 25;
    base.autoSize = true;
    base.autoCost = true;

    const variants = buildThreeScenarioDrafts(base, "Nairobi Depot", "12:00");
    expect(variants).toHaveLength(3);
    expect(variants.map((v) => v.key)).toEqual([
      "grid-tied",
      "balanced-hybrid",
      "high-autonomy",
    ]);

    const capexes = variants.map((variant) => {
      const inputs = draftToPreviewInputs(variant.draft, { catalog: DEFAULT_SIZING_CATALOG });
      const result = runPreview(inputs);
      expect(result.hours).toHaveLength(24);
      expect(result.dispatch.solarKwhDay).toBeGreaterThan(0);
      return inputs.financial.capexMinor;
    });

    expect(capexes[0]).toBeLessThanOrEqual(capexes[1]);
    expect(capexes[1]).toBeLessThanOrEqual(capexes[2]);
  });
});
