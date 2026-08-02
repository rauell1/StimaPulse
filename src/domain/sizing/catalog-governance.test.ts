import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "./catalog";
import {
  normalizeStoredSizingCatalog,
  parseGovernedSizingCatalog,
} from "./catalog-governance";

describe("sizing catalog governance", () => {
  it("accepts the governed fallback catalog", () => {
    expect(parseGovernedSizingCatalog(DEFAULT_SIZING_CATALOG).version).toBe(
      DEFAULT_SIZING_CATALOG.version,
    );
  });

  it("rejects a reviewed catalog without a review timestamp", () => {
    expect(() =>
      parseGovernedSizingCatalog({
        ...DEFAULT_SIZING_CATALOG,
        governance: {
          ...DEFAULT_SIZING_CATALOG.governance,
          reviewStatus: "reviewed",
          reviewedAt: null,
        },
      }),
    ).toThrow(/reviewedAt/);
  });

  it("labels legacy rows as draft and quote-required", () => {
    const withoutItemGovernance = structuredClone(DEFAULT_SIZING_CATALOG);
    withoutItemGovernance.governance = null as never;
    for (const item of [
      ...withoutItemGovernance.panels,
      ...withoutItemGovernance.inverters,
      ...withoutItemGovernance.batteries,
    ]) {
      delete item.governance;
    }
    const normalized = normalizeStoredSizingCatalog(withoutItemGovernance);

    expect(normalized.governance.reviewStatus).toBe("draft");
    expect(normalized.panels[0]?.governance?.lifecycleStatus).toBe(
      "quote-required",
    );
  });

  it("rejects duplicate component ids across product classes", () => {
    expect(() =>
      parseGovernedSizingCatalog({
        ...DEFAULT_SIZING_CATALOG,
        batteries: DEFAULT_SIZING_CATALOG.batteries.map((battery, index) =>
          index === 0
            ? { ...battery, id: DEFAULT_SIZING_CATALOG.panels[0]!.id }
            : battery,
        ),
      }),
    ).toThrow(/duplicated/);
  });
});
