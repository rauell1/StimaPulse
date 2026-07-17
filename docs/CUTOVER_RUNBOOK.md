# V1 → V2 Cutover Runbook

Companion to [DATA_MIGRATION_PLAN.md](./DATA_MIGRATION_PLAN.md). The machinery below is built and rehearsed (twice, synthetic snapshot, Neon branch — see MIGRATION_PLAN.md Phase 7). **The production run is gated on the decision block and must never start without it.**

## Decision gate (Roy signs off before anything runs against production V1)

| Decision | Options | Current default |
|---|---|---|
| V1 Supabase read access | DB connection string for `pnlylqdtaucoegotbycw` (Settings → Database), or a pg_dump handed over | **Blocked — required** |
| AI conversation history | migrate / don't migrate | don't migrate |
| Unclaimed-data retention | days before purge of unclaimed imports | 180 days |
| V1 write freeze window | date/time + announcement channel | undecided |
| Read-only V1 period after cutover | duration | 30 days proposed |

## Procedure

### A. Real inventory (read-only; repeatable any time)
1. `V1_SUPABASE_DB_URL=... npx tsx scripts/migration/export-snapshot.ts snapshot-A.json`
2. Review counts + spot-check the JSON. Update DATA_MIGRATION_PLAN.md §1 with real row counts.

### B. Staging rehearsals with real data (≥ 2, per plan)
1. Create a fresh Neon branch: `migration-rehearsal-N` (from production).
2. `TARGET_DATABASE_URL=<branch> npx tsx scripts/migration/import.ts snapshot-A.json --dry-run` — review the exception report (orphans, defaulted countries, renamed duplicates).
3. Run without `--dry-run`; verify the reconciliation block (`identityComplete: true`, inserted counts vs source).
4. Re-run the import — every `insertedThisRun` count must be 0 (idempotency).
5. Spot-check 2–3 representative accounts' data via SQL; test the claim flow with a test Neon Auth account whose verified email matches a snapshot user.
6. Delete the rehearsal branch.

### C. Production import (additive, quarantined)
1. Freeze V1 writes (or note the snapshot timestamp for a late-write delta pass).
2. Take the final snapshot (step A) — name it `snapshot-final`.
3. `TARGET_DATABASE_URL=<production pooled URL> npx tsx scripts/migration/import.ts snapshot-final.json --dry-run` → review → run for real.
4. Verify reconciliation; archive the report file with the snapshot.
5. **Nothing is user-visible yet**: imported orgs have no members until users claim via verified email — production import is safe to do ahead of the announcement.

### D. Claiming window and cutover
1. Announce V2; users sign in, verify email, and see the "Claim my V1 data" card on first run.
2. V1 goes read-only for the agreed period (30 days proposed).
3. Monitor claims: `SELECT claim_status, count(*) FROM v1_identity_map GROUP BY 1;` and audit events `v1.claim`.
4. Late V1 writes (if freeze wasn't total): re-export, re-run import — idempotency imports only the delta.

### E. Rollback
- Before cutover announcement: `DELETE FROM organizations WHERE id IN (SELECT imported_organization_id FROM v1_identity_map WHERE source_snapshot = '<id>')` then clear the map rows (cascade removes all imported data; claimed orgs must be excluded or users informed). Neon PITR covers the destructive-mistake case.
- V1 remains untouched throughout — rollback is always possible by simply continuing to run V1.

### F. Post-window cleanup
- After the retention period: purge unclaimed imports (same statement as rollback, filtered to `claim_status = 'unclaimed'`), record an audit event, update DATA_MIGRATION_PLAN.md.

## Known limitations (by design, documented)

- Imported runs are `illustrative` / `safaricharge-v1-import` — V1 stored summaries only; they are historical references, not reproducible calculations.
- Imported scenarios have no `draft` — "Duplicate" and "Edit in Plan" don't apply to them; users re-plan with the V1 data as reference (`raw_v1` retained in the assumption set).
- Sites default to KE / Africa/Nairobi where V1 stored no country — each instance is listed in the exception report for manual review.
- Claiming requires the user to have no fresh org yet (one-workspace model); users who built a new workspace first need support-assisted attachment (future multi-org work).
