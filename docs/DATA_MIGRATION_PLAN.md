# V1 → V2 Data-Migration Plan

Phase 0 deliverable. **Status: Proposed — execution is Phase 7 and must not start before Phases 1–6 are stable.**

## 1. V1 data inventory (from committed migrations)

Source: `supabase/migrations/*.sql` in the V1 repo (schema-level inventory). **Row counts, duplicates, orphans, and JSON-shape audits are Blocked** until a read-only export from the production Supabase project is authorized — they cannot be derived from the repository.

| V1 table | Owner key | RLS | Notes |
|---|---|---|---|
| `profiles` | `id → auth.users` | yes | email, `subscription_status`, `plan` (billing fields currently unused product-side) |
| `organizations` | — | yes (member read, admin update) | id, name, slug |
| `org_members` | `(org_id, user_id)` | yes | role enum `org_role` (owner/admin/member/viewer), invited_by |
| `saved_scenarios` | `user_id` | yes (own rows) | **user-owned, not org-owned**; 5 jsonb snapshots: config, finance, performance, location, engineering |
| `simulation_runs` | `user_id` | yes | scenario_id (nullable), system columns + `summary_json`; **summary only — full hourly outputs not persisted** |
| `sizing_projects` / `sizing_project_inputs` / `sizing_project_results` / `sizing_simulation_logs` | user | yes | sizing-engine workflow records |
| `battery_modules` | `user_id` nullable, `is_builtin` | yes | catalog + user custom entries |
| `solar_components_catalog`, `component_assets` | mixed | yes | component catalog |
| `africa_locations`, `irradiance_presets` | none (reference) | read-all | seeded reference data |
| `user_preferences` | `user_id` | yes | UI/preferences |
| `audit_log` | — | yes | privileged-action audit |
| `ai_conversations`, `ai_messages`, `ai_response_cache` | `user_id` | yes | AI assistant history |
| `rate_limit_counters` | — | — | operational, not migrated |

## 2. Mapping matrix

| V1 source | V2 target | Transform | Risk |
|---|---|---|---|
| Supabase `auth.users` | Neon Auth users | **Identity claiming, not copy** (see §3) | High |
| `profiles` | user profile + org membership | plan/subscription fields parked in migration archive (no V2 billing) | Low |
| `organizations`, `org_members` | `organizations`, `organization_members` | direct map; role enum identical | Low |
| — (implicit) | `sites` | **Synthesized**: V1 scenarios are user-owned with embedded location jsonb; each distinct location snapshot per user becomes a site under their personal org | Medium — heuristic grouping needs user review |
| `saved_scenarios` | `scenarios` + `assumption_sets` v1 | jsonb snapshots (config/finance/location/engineering) normalize into one versioned assumption set; unmappable keys preserved in `raw_v1` jsonb with provenance | Medium — jsonb shape drift across V1 versions |
| `simulation_runs`, `sizing_project_results`, `sizing_simulation_logs` | `calculation_runs` | imported as runs with `engine: 'v1-import'`, engine_version from V1 commit, `authoritative: false` (inputs incomplete → summaries cannot be reproduced); summary_json → outputs | Low, if labeled honestly |
| `battery_modules`, `solar_components_catalog`, `component_assets` | catalog tables | builtin rows re-seeded from V2 source of truth; user custom rows migrated with ownership | Low |
| `africa_locations`, `irradiance_presets` | `regional_presets` seed data | re-seeded with provenance/version fields added | Low |
| `user_preferences` | user preferences | direct | Low |
| `audit_log` | `audit_events` (archived partition) | imported read-only for history | Low |
| `ai_*` tables | **Not migrated** | AI assistant deferred; offer export on request | — |
| `rate_limit_counters`, `supabase/.temp` | **Not migrated** | operational state | — |

## 3. Identity migration strategy

Password hashes are **not** transferred — no assumption that Supabase Auth (GoTrue) hashes are compatible or safely importable into Neon Auth.

1. Export V1 users: id, normalized email (lowercased/trimmed), email-verified flag, created_at.
2. Import into a **restricted** `v1_identity_map` table (old user id, normalized email, claim status) — accessible only to the migration process, never to app queries.
3. A user claims their V1 data by signing in to V2 with Neon Auth using a **verified** email that exactly matches a **verified** V1 email; unverified V1 emails require a challenge (fresh verification mail to that address).
4. On successful claim: `v1_identity_map` records the Neon Auth user id, and ownership of the user's migrated rows is attached in one transaction; an audit event is written.
5. Never silently attach records on unverified email matches. Unclaimed data stays quarantined and is purged per retention policy after the rollback window.

## 4. Migration process (Phase 7)

1. Read-only snapshot export of production Supabase (pg_dump of mapped tables) — **requires explicit authorization; never run against live V1 as a side effect**.
2. Validate + normalize into the staging shape; produce an exception report (unparseable jsonb, orphan scenario_ids, missing timestamps, duplicate emails).
3. Import into a dedicated **Neon staging branch**.
4. Reconciliation: row counts per table, ownership counts per user, checksums over normalized jsonb, FK integrity, spot-check of representative accounts.
5. Rehearse the full run **at least twice** on refreshed snapshots; each rehearsal produces a signed-off reconciliation report.
6. Cutover plan: announce window → V1 write freeze (or late-write reconciliation query) → final delta import → verification → DNS/flag flip → V1 stays **read-only** through the rollback window.
7. Rollback: V2 tables for imported data are dropped/restored from the pre-import branch point; V1 read-only mode is lifted.

Script requirements (all enforced in review): idempotent (natural-key upserts keyed on V1 ids), version-controlled in `scripts/migration/`, `--dry-run` flag, transactional batches, restartable from checkpoint, structured progress logs, duplicate-import safe, reconciliation report emitted per run. **Never a startup hook or page-load side effect.**

## 5. Blockers

| Blocker | Needed from |
|---|---|
| Production Supabase read access / snapshot authorization | Roy |
| Confirmation that V1 `organizations`/`org_members` are actually populated (tables exist; usage unknown from repo alone) | production inventory |
| Decision on migrating AI conversation history | Roy (currently: not migrated) |
| Retention window length for unclaimed V1 data | Roy (proposed 180 days) |
