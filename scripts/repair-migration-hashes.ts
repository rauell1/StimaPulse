/**
 * One-time repair: inserts the current-file MD5 hashes for migrations whose
 * SQL content drifted after they were applied. Run once, then delete this file.
 *
 * Usage:
 *   DATABASE_URL_UNPOOLED=<direct-neon-url> npx tsx scripts/repair-migration-hashes.ts
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_UNPOOLED is required.");

const sql = neon(url);

const missingEntries = [
  { tag: "0002_sizing_catalogs",    when: 1784323102137 },
  { tag: "0003_peaceful_skaar",     when: 1784373925598 },
  { tag: "0005_oval_monster_badoon",when: 1785555416884 },
  { tag: "0011_aspiring_alice",     when: 1786706455419 },
];

for (const entry of missingEntries) {
  const file = path.join(process.cwd(), "drizzle", `${entry.tag}.sql`);
  const hash = createHash("md5").update(readFileSync(file)).digest("hex");
  await sql`INSERT INTO __drizzle_migrations (hash, created_at) VALUES (${hash}, ${entry.when})`;
  console.log(`Inserted ${entry.tag}: ${hash}`);
}

console.log("Done. Run npm run db:check to verify.");
