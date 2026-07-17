import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { regionalPresets } from "../src/db/schema";
import { regionalPresetSeeds } from "../src/db/seed/regional-presets";

/**
 * Idempotent seed for reference data (regional presets).
 * Usage: DATABASE_URL=postgres://... npx tsx scripts/seed.ts
 *
 * Presets are versioned records keyed on (slug, version); re-running skips
 * rows that already exist and never mutates existing versions.
 */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required.");
  const db = drizzle({ client: neon(url) });

  let inserted = 0;
  let skipped = 0;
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
    if (result.length > 0) inserted++;
    else skipped++;
  }
  console.log(
    JSON.stringify({ seeded: "regional_presets", inserted, skipped }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
