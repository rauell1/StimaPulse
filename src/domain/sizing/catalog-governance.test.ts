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

describe("catalog validation guards admin writes", () => {
  const base = DEFAULT_SIZING_CATALOG;

  it("accepts a catalog carrying operator audit metadata", () => {
    const edited = {
      ...base,
      governance: {
        ...base.governance,
        operatorEditedAt: "2026-08-24T10:00:00.000Z",
        auditLog: [
          {
            at: "2026-08-24T10:00:00.000Z",
            actor: "operator@example.com",
            action: "upsert" as const,
            entity: "inverter" as const,
            entityId: base.inverters[0]!.id,
            summary: "price change",
          },
        ],
      },
    };
    expect(() => parseGovernedSizingCatalog(edited)).not.toThrow();
  });

  it("still accepts a catalog with no audit metadata", () => {
    expect(() => parseGovernedSizingCatalog(base)).not.toThrow();
  });

  it("rejects a negative price so a bad edit is never written", () => {
    const broken = {
      ...base,
      inverters: base.inverters.map((item, index) =>
        index === 0 ? { ...item, price: -1 } : item,
      ),
    };
    expect(() => parseGovernedSizingCatalog(broken)).toThrow();
  });

  it("rejects a duplicated component id", () => {
    const broken = {
      ...base,
      panels: [...base.panels, base.panels[0]!],
    };
    expect(() => parseGovernedSizingCatalog(broken)).toThrow();
  });

  it("rejects a positive temperature coefficient", () => {
    const broken = {
      ...base,
      panels: base.panels.map((item, index) =>
        index === 0 ? { ...item, gammaFracPerC: 0.004 } : item,
      ),
    };
    expect(() => parseGovernedSizingCatalog(broken)).toThrow();
  });
});
