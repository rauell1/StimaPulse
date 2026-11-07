import { readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { foreignKeyAction } from "./migration/foreign-key-action";
import { normalizeIndexColumn } from "./migration/index-column";

/**
 * Baseline check: verifies the TARGET database's schema structurally matches
 * the journal's latest snapshot (drizzle/meta/NNNN_snapshot.json). `db:check`
 * only compares migration-file hashes against __drizzle_migrations; this
 * compares the actual tables, columns, types, defaults, indexes, and
 * constraints - so a database whose schema was applied outside the journal
 * (e.g. `drizzle-kit push`) is proven equivalent to the migrations, or the
 * drift is reported.
 *
 * Representation differences between drizzle's snapshot and what Postgres
 * stores are canonicalized away (NOT NULL / pkey artifacts, `= ANY(ARRAY)`
 * vs `IN (...)`, FK constraint naming, `(0) precision` literal casts,
 * table-qualified identifiers, and grouping parentheses).
 *
 * Usage:
 *   DATABASE_URL_UNPOOLED=<direct-neon-url> npm run db:schema-check
 * (falls back to DATABASE_URL when UNPOOLED is absent).
 *
 * Exit code 0 = live schema matches the latest snapshot. Exit code 1 =
 * structural drift - investigate before treating the ledger as truth.
 */

type ColumnDef = {
  type: string;
  notNull: boolean;
  default: string | null;
};

type IndexDef = {
  isUnique: boolean;
  columns: string[];
  partial: boolean;
};

type ConstraintDef = {
  kind: "check" | "fk" | "unique" | "pk";
  normalized: string;
};

type TableDef = {
  columns: Map<string, ColumnDef>;
  indexes: Map<string, IndexDef>;
  constraints: Map<string, ConstraintDef>;
};

// Drizzle pg type name -> information_schema.udt_name
const TYPE_TO_UDT: Record<string, string> = {
  uuid: "uuid",
  text: "text",
  jsonb: "jsonb",
  integer: "int4",
  bigint: "int8",
  boolean: "bool",
  "timestamp with time zone": "timestamptz",
  "double precision": "float8",
  date: "date",
};

function normalizeSql(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function stripCast(s: string): string {
  return s.replace(/\s*::[a-z_]+/gi, "").trim();
}

function normalizeDefault(s: string): string {
  return stripCast(s).replace(/\s+/g, " ").trim();
}

/**
 * Canonicalize a check-constraint expression so semantically identical
 * forms produced by drizzle vs. Postgres compare equal: `= ANY (ARRAY[a,b])`
 * becomes `IN (a,b)`, numeric literal casts `(0) precision` become `0`,
 * table-qualified identifiers are stripped, BETWEEN becomes an AND of
 * comparisons, identifiers are lower-cased while string literals are
 * preserved, and grouping parentheses/whitespace are dropped.
 */
function canonicalizeCheck(s: string): string {
  let out = stripCast(s);
  out = out.replace(/=\s*ANY\s*\(\s*ARRAY\[([^\]]*)\]\s*\)/gi, "IN ($1)");
  out = out.replace(/\((-?\d+)\)\s*precision/gi, "$1");
  out = out.replace(/"([a-z_][a-z0-9_]*)"\s*\./gi, "");
  // Postgres expands BETWEEN into `subject >= a AND subject <= b`; mirror that
  out = out.replace(/(.+?)\s+BETWEEN\s+(-?\d+)\s+AND\s+(-?\d+)/gi, "$1 >= $2 AND $1 <= $3");
  // lowercase everything outside single-quoted string literals
  const literals: string[] = [];
  out = out.replace(/'[^']*'/g, (m) => {
    literals.push(m);
    return `\u0001${literals.length - 1}\u0001`;
  });
  out = out.toLowerCase();
  if (out.startsWith("check")) out = out.slice(5); // pg_get_constraintdef prefix
  out = out.replace(/\u0001(\d+)\u0001/g, (_m, i: string) => literals[Number(i)]);
  out = out.replace(/"/g, ""); // bare identifier quotes are insignificant
  out = out.replace(/[()]/g, "");
  return out.replace(/\s+/g, "");
}

function loadSnapshot(): { tables: Map<string, TableDef>; latestTag: string } {
  const metaDir = path.join(process.cwd(), "drizzle", "meta");
  const journal = JSON.parse(
    readFileSync(path.join(metaDir, "_journal.json"), "utf8"),
  ) as { entries: Array<{ idx: number; tag: string }> };
  const latest = journal.entries[journal.entries.length - 1];
  if (!latest) throw new Error("migration journal is empty");

  const snapshot = JSON.parse(
    readFileSync(path.join(metaDir, `${String(latest.idx).padStart(4, "0")}_snapshot.json`), "utf8"),
  ) as {
    tables: Record<
      string,
      {
        columns: Record<string, { type: string; notNull: boolean; default?: unknown }>;
        indexes: Record<string, { isUnique: boolean; columns: Array<{ expression: string }>; where?: unknown }>;
        checkConstraints: Record<string, { value: string }>;
        foreignKeys: Record<string, { tableTo: string; columnsFrom: string[]; columnsTo: string[]; onDelete?: string; onUpdate?: string }>;
        uniqueConstraints: Record<string, { columns: string[] }>;
        compositePrimaryKeys: Record<string, { columns: string[] }>;
      }
    >;
  };

  const tables = new Map<string, TableDef>();
  for (const [key, t] of Object.entries(snapshot.tables)) {
    const name = key.split(".").pop() as string;
    const columns = new Map<string, ColumnDef>();
    for (const [cname, c] of Object.entries(t.columns)) {
      columns.set(cname, {
        type: c.type,
        notNull: c.notNull,
        default: c.default === undefined ? null : normalizeDefault(String(c.default)),
      });
    }
    const indexes = new Map<string, IndexDef>();
    for (const [iname, idx] of Object.entries(t.indexes)) {
      indexes.set(iname, {
        isUnique: idx.isUnique,
        columns: idx.columns.map((c) => normalizeIndexColumn(c.expression)),
        partial: idx.where !== undefined,
      });
    }
    // Constraints are keyed by canonical form so naming conventions don't
    // matter: checks/unique by name, FKs and composite PKs by their shape.
    const constraints = new Map<string, ConstraintDef>();
    for (const [cname, c] of Object.entries(t.checkConstraints)) {
      constraints.set(cname, { kind: "check", normalized: canonicalizeCheck(c.value) });
    }
    for (const c of Object.values(t.foreignKeys)) {
      constraints.set(fkKey(c.tableTo, c.columnsFrom, c.columnsTo, c.onDelete, c.onUpdate), {
        kind: "fk",
        normalized: fkKey(c.tableTo, c.columnsFrom, c.columnsTo, c.onDelete, c.onUpdate),
      });
    }
    for (const [cname, c] of Object.entries(t.uniqueConstraints)) {
      constraints.set(cname, { kind: "unique", normalized: canonicalizeCheck(`(${c.columns.join(",")})`) });
    }
    for (const c of Object.values(t.compositePrimaryKeys)) {
      constraints.set(pkKey(c.columns), { kind: "pk", normalized: pkKey(c.columns) });
    }
    tables.set(name, { columns, indexes, constraints });
  }

  return { tables, latestTag: latest.tag };
}

function fkKey(tableTo: string, from: string[], to: string[], onDelete?: string, onUpdate?: string): string {
  const del = (onDelete ?? "no action").toLowerCase();
  const upd = (onUpdate ?? "no action").toLowerCase();
  return normalizeSql(`FK ${tableTo} (${from.join(",")}) -> (${to.join(",")}) del=${del} upd=${upd}`);
}

function pkKey(cols: string[]): string {
  return normalizeSql(`PK (${cols.join(",")})`);
}

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL_UNPOOLED (or DATABASE_URL) is required. Point it at the database whose schema you want to verify.",
    );
  }

  const { tables: expected, latestTag } = loadSnapshot();
  const sql = neon(url);

  const columnRows = await sql`
    select table_name, column_name, udt_name, is_nullable, column_default
    from information_schema.columns
    where table_schema = 'public' and table_name <> '__drizzle_migrations'
    order by table_name, ordinal_position`;
  const indexRows = await sql`
    select t.relname as table_name, i.relname as index_name, ix.indisunique,
           pg_get_indexdef(ix.indexrelid) as indexdef,
           -- One entry per key column: its name, or the expression text for an
           -- expression column such as lower(name) (stored with attnum 0).
           (select array_agg(pg_get_indexdef(ix.indexrelid, k.ord::int, true) order by k.ord)
              from unnest(ix.indkey) with ordinality as k(attnum, ord)
             where k.ord <= ix.indnkeyatts) as columns
      from pg_index ix
      join pg_class t on t.oid = ix.indrelid
      join pg_class i on i.oid = ix.indexrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public' and ix.indisprimary = false
       and t.relname <> '__drizzle_migrations'
       -- Exclude indexes that merely back a named UNIQUE/PK table
       -- constraint (pg_constraint.conindid) - those are compared as
       -- constraints below, not as standalone indexes in the snapshot.
       and not exists (select 1 from pg_constraint c2 where c2.conindid = ix.indexrelid)
     order by t.relname, i.relname`;
  const constraintRows = await sql`
    select t.relname as table_name, con.conname, con.contype,
           pg_get_constraintdef(con.oid) as def
      from pg_constraint con
      join pg_class t on t.oid = con.conrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public' and t.relname <> '__drizzle_migrations'
     order by t.relname, con.conname`;

  const live = new Map<string, TableDef>();
  for (const r of columnRows) {
    const tname = String(r.table_name);
    if (!live.has(tname)) live.set(tname, { columns: new Map(), indexes: new Map(), constraints: new Map() });
    live.get(tname)!.columns.set(String(r.column_name), {
      type: String(r.udt_name),
      notNull: r.is_nullable === "NO",
      default: r.column_default === null ? null : normalizeDefault(String(r.column_default)),
    });
  }
  for (const r of indexRows) {
    const tname = String(r.table_name);
    if (!live.has(tname)) live.set(tname, { columns: new Map(), indexes: new Map(), constraints: new Map() });
    const def = String(r.indexdef);
    const rawCols = r.columns;
    const cols = Array.isArray(rawCols)
      ? rawCols.map((c: unknown) => normalizeIndexColumn(String(c)))
      : String(rawCols ?? "")
          .replace(/[{}]/g, "")
          .split(",")
          .filter((c: string) => c.length > 0)
          .map(normalizeIndexColumn);
    live.get(tname)!.indexes.set(String(r.index_name), {
      isUnique: Boolean(r.indisunique),
      columns: cols,
      partial: /\bwhere\b/i.test(def),
    });
  }
  for (const r of constraintRows) {
    const tname = String(r.table_name);
    if (!live.has(tname)) live.set(tname, { columns: new Map(), indexes: new Map(), constraints: new Map() });
    const kind = String(r.contype);
    if (kind === "n") continue; // NOT NULL constraints are column attributes in the snapshot
    const name = String(r.conname);
    const def = String(r.def);
    const cons = live.get(tname)!.constraints;
    if (kind === "c") {
      cons.set(name, { kind: "check", normalized: canonicalizeCheck(def) });
    } else if (kind === "f") {
      const m = def.match(/FOREIGN KEY \(([^)]+)\) REFERENCES ([^(]+)\(([^)]+)\)(.*)/i);
      if (!m) {
        cons.set(`FK:${normalizeSql(def)}`, { kind: "fk", normalized: normalizeSql(def) });
        continue;
      }
      const [, from, tableTo, to, tail] = m;
      const del = foreignKeyAction(tail, "DELETE");
      const upd = foreignKeyAction(tail, "UPDATE");
      const fromCols = from.split(",").map((c) => c.trim().replace(/"/g, ""));
      const toCols = to.split(",").map((c) => c.trim().replace(/"/g, ""));
      const key = fkKey(tableTo.trim().replace(/"/g, ""), fromCols, toCols, del, upd);
      cons.set(key, { kind: "fk", normalized: key });
    } else if (kind === "u") {
      const m = def.match(/UNIQUE \(([^)]+)\)/i);
      const cols = (m?.[1] ?? "")
        .split(",")
        .map((c) => c.trim().replace(/"/g, ""))
        .filter((c) => c.length > 0);
      // Keyed by name, like check constraints - the snapshot's
      // uniqueConstraints are keyed by name too (see loadSnapshot).
      cons.set(name, { kind: "unique", normalized: canonicalizeCheck(`(${cols.join(",")})`) });
    } else if (kind === "p") {
      const m = def.match(/PRIMARY KEY \(([^)]+)\)/i);
      const cols = (m?.[1] ?? "")
        .split(",")
        .map((c) => c.trim().replace(/"/g, ""))
        .filter((c) => c.length > 0);
      if (cols.length < 2) continue; // single-column PKs are column flags in the snapshot
      const key = pkKey(cols);
      cons.set(key, { kind: "pk", normalized: key });
    }
  }

  // --- compare -------------------------------------------------------------
  const problems: string[] = [];
  const expectedTables = new Set(expected.keys());
  const liveTables = new Set(live.keys());
  for (const t of liveTables) if (!expectedTables.has(t)) problems.push(`extra table in DB: ${t}`);
  for (const t of expectedTables) if (!liveTables.has(t)) problems.push(`missing table in DB: ${t}`);

  for (const [tname, exp] of expected) {
    const act = live.get(tname);
    if (!act) continue;

    const expCols = new Set(exp.columns.keys());
    const actCols = new Set(act.columns.keys());
    for (const c of actCols) if (!expCols.has(c)) problems.push(`${tname}: extra column ${c}`);
    for (const c of expCols) {
      if (!actCols.has(c)) {
        problems.push(`${tname}: missing column ${c}`);
        continue;
      }
      const e = exp.columns.get(c)!;
      const a = act.columns.get(c)!;
      const expType = TYPE_TO_UDT[e.type] ?? e.type;
      if (expType !== a.type) problems.push(`${tname}.${c}: type ${a.type} != expected ${expType}`);
      if (e.notNull !== a.notNull) problems.push(`${tname}.${c}: nullability mismatch (expected ${e.notNull ? "NOT NULL" : "nullable"})`);
      if ((e.default ?? null) !== a.default) {
        problems.push(`${tname}.${c}: default '${a.default ?? "none"}' != expected '${e.default ?? "none"}'`);
      }
    }

    const expIdx = new Set(exp.indexes.keys());
    const actIdx = new Set(act.indexes.keys());
    for (const i of actIdx) if (!expIdx.has(i)) problems.push(`${tname}: extra index ${i}`);
    for (const i of expIdx) {
      if (!actIdx.has(i)) {
        problems.push(`${tname}: missing index ${i}`);
        continue;
      }
      const e = exp.indexes.get(i)!;
      const a = act.indexes.get(i)!;
      if (e.isUnique !== a.isUnique) problems.push(`${tname}.${i}: uniqueness mismatch`);
      if (e.columns.join(",") !== a.columns.join(",")) {
        problems.push(`${tname}.${i}: columns [${a.columns.join(",")}] != expected [${e.columns.join(",")}]`);
      }
      if (e.partial !== a.partial) problems.push(`${tname}.${i}: partial/WHERE mismatch`);
    }

    const expCons = new Set(exp.constraints.keys());
    const actCons = new Set(act.constraints.keys());
    for (const c of actCons) if (!expCons.has(c)) problems.push(`${tname}: extra constraint ${c}`);
    for (const c of expCons) {
      if (!actCons.has(c)) {
        problems.push(`${tname}: missing constraint ${c}`);
        continue;
      }
      const e = exp.constraints.get(c)!;
      const a = act.constraints.get(c)!;
      if (e.kind !== a.kind) problems.push(`${tname}.${c}: kind ${a.kind} != expected ${e.kind}`);
      else if (e.normalized !== a.normalized) {
        problems.push(`${tname}.${c}: definition differs\n    DB:  ${a.normalized}\n    exp: ${e.normalized}`);
      }
    }
  }

  if (problems.length > 0) {
    console.error(`Schema drift against snapshot (latest: ${latestTag}):`);
    for (const p of problems) console.error(`  - ${p}`);
    console.error("");
    console.error(`Expected ${expected.size} tables, found ${live.size}. Investigate before treating the ledger as truth.`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `OK: live schema matches the migration snapshot ${latestTag} (${live.size} tables, structural check clean).`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
