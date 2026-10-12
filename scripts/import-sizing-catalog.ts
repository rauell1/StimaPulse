import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { neon } from "@neondatabase/serverless";
import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { sizingCatalogs } from "../src/db/schema";
import {
  normalizeStoredSizingCatalog,
  parseGovernedSizingCatalog,
} from "../src/domain/sizing/catalog-governance";

interface Arguments {
  file: string;
  activate: boolean;
  slug: string;
}

function parseArguments(argv: string[]): Arguments {
  const activate = argv.includes("--activate");
  const positional = argv.filter((value) => !value.startsWith("--"));
  const slugFlag = argv.find((value) => value.startsWith("--slug="));
  const file = positional[0];
  if (!file) {
    throw new Error(
      "Usage: npm run catalog:import -- <catalog.json> [--slug=kenya] [--activate]",
    );
  }
  const slug = slugFlag?.slice("--slug=".length) ?? "kenya";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Catalog slug must contain lowercase letters, numbers, or hyphens.");
  }
  return { file: resolve(file), activate, slug };
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function catalogDigest(catalog: unknown): string {
  return createHash("sha256").update(canonicalJson(catalog)).digest("hex");
}

async function main() {
  const args = parseArguments(process.argv.slice(2));
  const raw = await readFile(args.file, "utf8");
  const catalog = parseGovernedSizingCatalog(JSON.parse(raw) as unknown);
  const digest = catalogDigest(catalog);
  const summary = {
    mode: args.activate ? "activate" : "dry-run",
    slug: args.slug,
    version: catalog.version,
    region: catalog.costBook.region,
    currency: catalog.costBook.currency,
    reviewStatus: catalog.governance.reviewStatus,
    effectiveFrom: catalog.governance.effectiveFrom,
    sha256: digest,
    counts: {
      panels: catalog.panels.length,
      inverters: catalog.inverters.length,
      batteries: catalog.batteries.length,
      cables: catalog.cables.length,
    },
  };

  if (!args.activate) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }
  if (catalog.governance.reviewStatus !== "reviewed") {
    throw new Error("Only a reviewed catalog can be activated.");
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for --activate.");
  }

  const database = drizzle({ client: neon(databaseUrl) });
  const inserted = await database
    .insert(sizingCatalogs)
    .values({
      slug: args.slug,
      version: catalog.version,
      region: catalog.costBook.region,
      currency: catalog.costBook.currency,
      source: catalog.source,
      governance: catalog.governance,
      isActive: false,
      panels: catalog.panels,
      inverters: catalog.inverters,
      batteries: catalog.batteries,
      cables: catalog.cables,
      costBook: catalog.costBook,
    })
    .onConflictDoNothing({
      target: [sizingCatalogs.slug, sizingCatalogs.version],
      where: sql`${sizingCatalogs.organizationId} IS NULL`,
    })
    .returning({ id: sizingCatalogs.id });

  let targetId = inserted[0]?.id;
  if (!targetId) {
    const existing = await database
        .select({
          id: sizingCatalogs.id,
          version: sizingCatalogs.version,
          source: sizingCatalogs.source,
          governance: sizingCatalogs.governance,
          panels: sizingCatalogs.panels,
          inverters: sizingCatalogs.inverters,
          batteries: sizingCatalogs.batteries,
          cables: sizingCatalogs.cables,
          costBook: sizingCatalogs.costBook,
        })
        .from(sizingCatalogs)
        .where(
          and(
            eq(sizingCatalogs.slug, args.slug),
            eq(sizingCatalogs.version, catalog.version),
            isNull(sizingCatalogs.organizationId),
          ),
        )
        .limit(1);
    const target = existing[0];
    if (!target) throw new Error("Catalog row could not be created or located.");
    const stored = normalizeStoredSizingCatalog(target);
    if (catalogDigest(stored) !== digest) {
      throw new Error(
        "This slug and version already exist with different content. Use a new version instead of overwriting history.",
      );
    }
    targetId = target.id;
  }

  await database.batch([
    database
      .update(sizingCatalogs)
      .set({ isActive: false })
      .where(and(eq(sizingCatalogs.region, catalog.costBook.region), isNull(sizingCatalogs.organizationId))),
    database
      .update(sizingCatalogs)
      .set({ isActive: true })
      .where(and(eq(sizingCatalogs.id, targetId), isNull(sizingCatalogs.organizationId))),
  ]);

  console.log(JSON.stringify({ ...summary, activatedCatalogId: targetId }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Catalog import failed.");
  process.exitCode = 1;
});
