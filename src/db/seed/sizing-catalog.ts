import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";

/**
 * Seed definition for the sizing catalog. The in-code
 * `DEFAULT_SIZING_CATALOG` is the single source of the seed and the
 * offline fallback; the database row seeded from it is the runtime source
 * of truth (mirrors how regional presets are seeded).
 */
export interface SizingCatalogSeed {
  slug: string;
  version: string;
  region: string;
  currency: string;
  source: string;
  governance: unknown;
  panels: unknown;
  inverters: unknown;
  batteries: unknown;
  cables: unknown;
  costBook: unknown;
}

export const sizingCatalogSeeds: SizingCatalogSeed[] = [
  {
    slug: "kenya",
    version: DEFAULT_SIZING_CATALOG.version,
    region: DEFAULT_SIZING_CATALOG.costBook.region,
    currency: DEFAULT_SIZING_CATALOG.costBook.currency,
    source: DEFAULT_SIZING_CATALOG.source,
    governance: DEFAULT_SIZING_CATALOG.governance,
    panels: DEFAULT_SIZING_CATALOG.panels,
    inverters: DEFAULT_SIZING_CATALOG.inverters,
    batteries: DEFAULT_SIZING_CATALOG.batteries,
    cables: DEFAULT_SIZING_CATALOG.cables,
    costBook: DEFAULT_SIZING_CATALOG.costBook,
  },
];
