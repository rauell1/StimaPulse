import { afterEach, describe, expect, it, vi } from "vitest";
import { currentAssistantPreview, publishAssistantPreview, subscribeAssistantPreview } from "./live-context";
import type { PreviewAssistantContext } from "./preview-context";

const design: PreviewAssistantContext = {
  authority: "preview", solarKwh: 1, demandKwh: 2, gridImportKwh: 1, batteryThroughputKwh: 0,
  renewablePct: 50, selfConsumptionPct: 100, curtailedKwh: 0, unservedKwh: 0,
  pvKwp: 10, batteryKwh: 0, inverterKw: 8, warnings: [],
};

describe("assistant live context", () => {
  afterEach(() => publishAssistantPreview(null));

  it("is empty until a design is published and empties again when cleared", () => {
    expect(currentAssistantPreview()).toBeNull();
    publishAssistantPreview(design);
    expect(currentAssistantPreview()).toBe(design);
    publishAssistantPreview(null);
    expect(currentAssistantPreview()).toBeNull();
  });

  it("tells subscribers about changes only, and stops after unsubscribing", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAssistantPreview(listener);
    publishAssistantPreview(design);
    publishAssistantPreview(design);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    publishAssistantPreview(null);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
