import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "./catalog";
import {
  importedSizingCatalogSchema,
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

describe("cost book guards", () => {
  const base = DEFAULT_SIZING_CATALOG;

  it("accepts a plausible rate change", () => {
    const edited = {
      ...base,
      costBook: { ...base.costBook, vatFrac: 0.18, mountingPerKwp: 9000 },
    };
    expect(() => parseGovernedSizingCatalog(edited)).not.toThrow();
  });

  it("rejects a VAT fraction above 1, which would be a percentage typo", () => {
    const broken = { ...base, costBook: { ...base.costBook, vatFrac: 16 } };
    expect(() => parseGovernedSizingCatalog(broken)).toThrow();
  });

  it("rejects a negative installation fraction", () => {
    const broken = {
      ...base,
      costBook: { ...base.costBook, installationFrac: -0.1 },
    };
    expect(() => parseGovernedSizingCatalog(broken)).toThrow();
  });

  it("rejects a negative balance-of-system rate", () => {
    const broken = { ...base, costBook: { ...base.costBook, transport: -1 } };
    expect(() => parseGovernedSizingCatalog(broken)).toThrow();
  });

  it("records a cost-book audit entry", () => {
    const edited = {
      ...base,
      governance: {
        ...base.governance,
        operatorEditedAt: "2026-08-24T12:00:00.000Z",
        auditLog: [
          {
            at: "2026-08-24T12:00:00.000Z",
            actor: "operator@example.com",
            action: "upsert" as const,
            entity: "cost-book" as const,
            entityId: "cost-book",
            summary: "VAT 0.18",
          },
        ],
      },
    };
    expect(() => parseGovernedSizingCatalog(edited)).not.toThrow();
  });
});

describe("catalog snapshot import", () => {
  const base = DEFAULT_SIZING_CATALOG;

  it("accepts a snapshot produced by the export action", () => {
    // Export serialises the live catalog verbatim, so a round trip through
    // JSON is exactly what import receives.
    const roundTripped = JSON.parse(JSON.stringify(base));
    expect(() => importedSizingCatalogSchema.parse(roundTripped)).not.toThrow();
  });

  it("does not require version, source, or governance from the file", () => {
    const productsOnly = {
      panels: base.panels,
      inverters: base.inverters,
      batteries: base.batteries,
      cables: base.cables,
      costBook: base.costBook,
    };
    expect(() => importedSizingCatalogSchema.parse(productsOnly)).not.toThrow();
  });

  it("rejects a snapshot with an empty product list", () => {
    const empty = { ...base, inverters: [] };
    expect(() => importedSizingCatalogSchema.parse(empty)).toThrow();
  });

  it("rejects a snapshot carrying an invalid price", () => {
    const broken = {
      ...base,
      panels: base.panels.map((item, index) =>
        index === 0 ? { ...item, price: -5 } : item,
      ),
    };
    expect(() => importedSizingCatalogSchema.parse(broken)).toThrow();
  });

  it("rejects a snapshot missing the cost book", () => {
    const withoutCostBook = {
      panels: base.panels,
      inverters: base.inverters,
      batteries: base.batteries,
      cables: base.cables,
    };
    expect(() => importedSizingCatalogSchema.parse(withoutCostBook)).toThrow();
  });
});

it("accepts legacy catalogs without EV chargers", () => {
  const legacy = { ...DEFAULT_SIZING_CATALOG };
  delete (legacy as Partial<typeof legacy>).evChargers;
  expect(normalizeStoredSizingCatalog(legacy).evChargers).toEqual(DEFAULT_SIZING_CATALOG.evChargers);
  expect(importedSizingCatalogSchema.parse(legacy).evChargers).toEqual([]);
});

it("rejects malformed EV charger data instead of treating it as absent", () => {
  for (const evChargers of [null, "[]", [{ ...DEFAULT_SIZING_CATALOG.evChargers[0], id: "bad/id" }]]) {
    const invalid = { ...DEFAULT_SIZING_CATALOG, evChargers };
    expect(() => normalizeStoredSizingCatalog(invalid)).toThrow();
    expect(() => parseGovernedSizingCatalog(invalid)).toThrow();
    expect(() => importedSizingCatalogSchema.parse(invalid)).toThrow();
  }
});
