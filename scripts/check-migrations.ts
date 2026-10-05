import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

/**
 * Pre-deploy guard: verifies the TARGET database has applied every migration
 * committed in the repo before code that reads those tables/columns ships.
 *
 * It uses the same truth drizzle-kit uses: each entry in
 * drizzle/meta/_journal.json has a SQL file whose sha256 hash must appear in the
 * database's __drizzle_migrations bookkeeping table. A missing hash means the
 * migration was never applied (or the file drifted from what ran) and a
 * deploy would hit a missing table/column at request time.
 *
 * Usage:
 *   DATABASE_URL_UNPOOLED=<direct-neon-url> npm run db:check
 * (falls back to DATABASE_URL when UNPOOLED is absent).
 *
 * Exit code 0 = database is up to date. Exit code 1 = blocking: run
 * `DATABASE_URL_UNPOOLED=... npm run db:migrate` against the target database
 * before deploying.
 */
async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL_UNPOOLED (or DATABASE_URL) is required. Point it at the database you are about to deploy to.",
    );
  }
  // Name the target on every verdict so a check against the wrong database is
  // visible in CI logs (the host/port/database are not secret).
  const target = (() => {
    try {
      const parsed = new URL(url);
      return `${parsed.host}${parsed.pathname !== "/" ? parsed.pathname : ""}`;
    } catch {
      return "(unparsable URL)";
    }
  })();

  const journalPath = path.join(process.cwd(), "drizzle", "meta", "_journal.json");
  const journal = JSON.parse(
    readFileSync(journalPath, "utf8"),
  ) as { entries: Array<{ idx: number; tag: string }> };
  const entries = journal.entries;

  const sql = neon(url);

  let applied = new Set<string>();
  let totalRows = 0;
  try {
    const rows = await sql`select hash from drizzle.__drizzle_migrations`;
    totalRows = rows.length;
    applied = new Set(rows.map((row) => String(row.hash)));
  } catch (err) {
    // Log the real error so CI shows auth failures instead of "all migrations missing".
    console.error("Warning: could not read drizzle.__drizzle_migrations:", err instanceof Error ? err.message : String(err));
  }
  console.log(`drizzle.__drizzle_migrations: ${totalRows} rows, ${applied.size} distinct hashes`);

  const missing: string[] = [];
  const localHashes = new Set<string>();
  const lineEndingMismatch: string[] = [];
  for (const entry of entries) {
    const file = path.join(process.cwd(), "drizzle", `${entry.tag}.sql`);
    if (!existsSync(file)) {
      missing.push(`${entry.tag} (SQL file missing from repo)`);
      continue;
    }
    const content = readFileSync(file, "utf8");
    const hash = createHash("sha256").update(content).digest("hex");
    localHashes.add(hash);
    const lfHash = createHash("sha256").update(content.replace(/\r\n/g, "\n")).digest("hex");
    if (!applied.has(hash) && applied.has(lfHash)) {
      lineEndingMismatch.push(entry.tag);
      localHashes.add(lfHash);
    } else if (!applied.has(hash)) missing.push(entry.tag);
  }

  const unknown = [...applied].filter(hash => !localHashes.has(hash));
  if (missing.length || unknown.length || lineEndingMismatch.length) {
    console.error(`Blocking deploy: migration history differs (target: ${target}).`);
    for (const tag of lineEndingMismatch) console.error(`  CRLF checkout mismatch: ${tag}. Restore LF endings; do not edit the database ledger.`);
    for (const tag of missing) console.error(`  Missing exact hash: ${tag}. It may be unapplied or modified after application.`);
    if (unknown.length) console.error(`  ${unknown.length} database hashes are absent from this checkout. Verify branch and immutable migration files.`);
    console.error("Compare the ledger and Git history before applying SQL. Do not replay historical migrations or rewrite recorded hashes blindly.");
    process.exit(1);
  }

  const latest = entries[entries.length - 1]?.tag ?? "none";
  console.log(
    `OK: database has all ${entries.length} migrations applied (latest: ${latest}) (target: ${target}).`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
