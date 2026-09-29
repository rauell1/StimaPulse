# Database migrations - runbook

Short operational guide for applying Drizzle migrations to Neon. The one rule
that matters: **never deploy code that reads a table/column before the
migration creating it has been applied to the target database.** The
`/workspace/decisions` 500 (Vercel reference `3701859960`) happened because
the production database lagged the repo's schema - the gate below exists so
that cannot repeat.

## Rules of the road

- Migrations are **forward-only**. There are no down migrations; you cannot
  "undo" an applied file.
- **Never use `drizzle-kit push` against a deployed database.** It applies
  schema without writing the journal - exactly how the production ledger went
  missing (see "Schema baseline" below). Schema changes go through
  `db:generate` -> commit -> `db:migrate` only.
- **Never edit an applied migration file.** Drizzle records each file's hash
  in `__drizzle_migrations`; editing an applied file breaks `db:check` and
  CI's drift check, and `db:migrate` will refuse or re-apply unpredictably.
  To reverse something, write a NEW migration.
- **Migration SQL files are LF-only** (pinned in `.gitattributes`). The hash
  checks compare file bytes, so CRLF vs LF would make `db:check` disagree
  between Windows and Linux. Never introduce CRLF into `drizzle/*.sql` or
  `drizzle/meta/*.json`; if a fresh checkout shows them as CRLF, fix with
  `git add --renormalize drizzle`.
- Prefer **additive (expand) migrations** - new tables/columns, nullable or
  defaulted - so the previous build keeps working against the new schema.
  This preserves the rollback window (old code ignores new schema objects).
- Every schema change needs three committed artifacts: the `.sql` migration,
  its snapshot, and the updated journal entry (all produced by
  `npm run db:generate`). CI's drift check fails if these are out of sync.

## The pre-deploy gate

```bash
DATABASE_URL_UNPOOLED=<direct-neon-url> npm run db:check
```

Compares every migration in `drizzle/meta/_journal.json` (by file hash)
against the target database's `__drizzle_migrations` table. **Exit 0** =
database is up to date. **Exit 1** = blocks the deploy and lists the missing
migrations. Run it in CI and before any manual `vercel deploy`; always point
it at the database the deploy will use.

### Enforced in CI

The `verify` job checks committed schema/migration drift. Before browser tests,
CI applies migrations to the isolated E2E endpoint and verifies its ledger and
schema. The migration guard rejects the production endpoint, including its pooled
alias. On main, the production verification job waits until the exact commit is
served, then performs read-only ledger and schema checks. Vercel's build command
applies migrations before building the app. See [DEPLOYMENT.md](./DEPLOYMENT.md)
for required secrets and rehearsal rules. CI never applies E2E migrations to production.

## Schema baseline (production, 16 Aug 2026)

The production database's schema was originally applied outside the migration
journal (via `drizzle-kit push`), so `__drizzle_migrations` was absent while
all 31 tables existed. It was baselined in two steps:

1. **Ledger reconciliation** - recorded all 12 committed migration hashes in
   `__drizzle_migrations` WITHOUT re-running the SQL (the schema already
   existed; re-running would have failed on existing objects). `db:check`
   now passes against production.
2. **Structural verification** - `DATABASE_URL_UNPOOLED=<target> npm run db:schema-check`
   compares the live schema (tables, columns, types, defaults, indexes,
   checks, FKs, composite PKs) against the journal's latest snapshot
   (`drizzle/meta/0011_snapshot.json`), canonicalizing representation
   differences (NOT NULL/pkey artifacts, `= ANY (ARRAY...)` vs `IN (...)`, FK
   naming, literal casts, quoting, BETWEEN expansion). Result: **clean - all
   31 tables match the snapshot**. Exit 1 reports any real drift.

From this point the journal is the single source of truth for production.

## Local (dev) workflow

1. `cp .env.example .env.local` and fill in `DATABASE_URL` (pooled) and
   `DATABASE_URL_UNPOOLED` (direct) - point them at a **local/dev Neon
   branch**, never production.
2. Change `src/db/schema.ts`, then generate the migration:

   ```bash
   npm run db:generate
   ```

3. Review the generated SQL in `/drizzle/NNNN_name.sql` - check it for
   unexpected drops or rewrites before applying.
4. Apply it to the dev database:

   ```bash
   npm run db:migrate        # reads DATABASE_URL_UNPOOLED (drizzle.config.ts)
   ```

5. Confirm the dev database is in sync, then run the suite:

   ```bash
   npm run db:check && npm run typecheck && npm test
   ```

6. Commit the migration file, its snapshot, and the journal entry together
   with the schema change.

## Production Neon workflow

Option A - direct (safe for additive migrations):

```bash
# 1. Verify prod is in sync BEFORE anything ships
DATABASE_URL_UNPOOLED=<prod-unpooled> npm run db:check

# 2. Apply the pending migrations
DATABASE_URL_UNPOOLED=<prod-unpooled> npm run db:migrate

# 3. Confirm
DATABASE_URL_UNPOOLED=<prod-unpooled> npm run db:check
```

Option B - branch and promote (for risky or destructive migrations):

1. In the Neon console, create a **database branch** from production.
2. Run `db:check` and `db:migrate` against the branch's unpooled URL; verify
   the app against it (staging deploy).
3. Promote the branch to primary (or repoint `DATABASE_URL` /
   `DATABASE_URL_UNPOOLED`), then deploy the new code.

Sequence on release day: **migrate first, deploy code second.** The app and
DB may briefly run at different schema versions; additive migrations make
that window harmless.

## Rollback

There is no "undo migration" button. Three strategies, in order of
preference:

1. **Redeploy the previous build (rollback window).** If the migration was
   additive and the old code is compatible with the new schema, rolling back
   the application alone restores service while the DB stays ahead - the
   standard path. `db:check` is green in both directions because the DB has
   *more* than the old code needs.
2. **Corrective forward migration.** To remove or reshape something, write a
   NEW migration that reverses it, apply it through the normal workflow, then
   redeploy. Never edit the already-applied file.
3. **Neon point-in-time restore (last resort).** For data loss, restore the
   database (or a branch) to a timestamp before the bad change, then
   re-apply only the migrations up to the desired state.

## Troubleshooting: the drift failure

- **Symptom:** deployed page 500s (e.g., `/workspace/decisions`), Vercel
  shows "We hit an unexpected problem"; locally the queries work.
- **Diagnosis:** `DATABASE_URL_UNPOOLED=<target> npm run db:check` exits 1
  and names the missing migrations.
- **Fix:** apply them with `npm run db:migrate` against the target database,
  then redeploy.
- **Prevention:** the gate above, enforced in CI (see "Enforced in CI") and
  before any manual deploy.

## 0028 operations liveness and AI data use (2026-09-29)

Additive only: creates `operational_heartbeats` (scan-worker and daily-maintenance
liveness, no document data) and adds nullable `uploaded_assets.ai_data_use`. Existing
rows get `NULL`, which means "not attested": their content is never sent to the AI
provider again (historical completed extractions stay readable). Rolling the
application back leaves both objects unused and harmless. Verified on 2026-09-29 by
applying all 29 migrations to a disposable local PostgreSQL 16 cluster (Neon's
`auth.user_id()` and `authenticated`/`anonymous` roles were stubbed locally) and by the
CI drift check (`No schema changes`).
