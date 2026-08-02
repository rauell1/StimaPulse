import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { regionalPresets, sizingCatalogs } from "../src/db/schema";
import { regionalPresetSeeds } from "../src/db/seed/regional-presets";
import { sizingCatalogSeeds } from "../src/db/seed/sizing-catalog";

/**
 * Idempotent seed for reference data (regional presets, sizing catalogs).
 * Usage: DATABASE_URL=postgres://... npx tsx scripts/seed.ts
 *
 * Records are versioned and keyed on (slug, version); re-running skips rows
 * that already exist and never mutates existing versions.
 */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required.");
  const db = drizzle({ client: neon(url) });

  let presetInserted = 0;
  let presetSkipped = 0;
  for (const seed of regionalPresetSeeds) {
    const result = await db
      .insert(regionalPresets)
      .values({
        slug: seed.slug,
        version: seed.version,
        countryCode: seed.countryCode,
        utility: seed.utility,
        currency: seed.currency,
        nominalVoltageV: seed.nominalVoltageV,
        frequencyHz: seed.frequencyHz,
        gridEmissionsKgCo2PerKwh: seed.gridEmissionsKgCo2PerKwh,
        data: seed.data,
        source: seed.source,
        sourceUrl: seed.sourceUrl,
        lastReviewed: seed.lastReviewed,
        completeness: seed.completeness,
      })
      .onConflictDoNothing({
        target: [regionalPresets.slug, regionalPresets.version],
      })
      .returning({ id: regionalPresets.id });
    if (result.length > 0) presetInserted++;
    else presetSkipped++;
  }
  console.log(
    JSON.stringify({
      seeded: "regional_presets",
      inserted: presetInserted,
      skipped: presetSkipped,
    }),
  );

  let catalogInserted = 0;
  let catalogSkipped = 0;
  for (const seed of sizingCatalogSeeds) {
    const result = await db
      .insert(sizingCatalogs)
      .values({
        slug: seed.slug,
        version: seed.version,
        region: seed.region,
        currency: seed.currency,
        source: seed.source,
        governance: seed.governance,
        panels: seed.panels,
        inverters: seed.inverters,
        batteries: seed.batteries,
        cables: seed.cables,
        costBook: seed.costBook,
      })
      .onConflictDoNothing({
        target: [sizingCatalogs.slug, sizingCatalogs.version],
      })
      .returning({ id: sizingCatalogs.id });
    if (result.length > 0) catalogInserted++;
    else catalogSkipped++;
  }
  console.log(
    JSON.stringify({
      seeded: "sizing_catalogs",
      inserted: catalogInserted,
      skipped: catalogSkipped,
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
