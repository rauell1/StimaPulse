# Database Design — SafariCharge V2 (design only)

**Status: Proposed.** No application schema, migrations, or queries exist in the repository. Nothing here is enforced yet. Do not describe it as implemented.

## Ownership boundary

- **Neon Auth tables** (users, sessions, accounts) are owned by Neon Auth; the application treats the auth user id as an external identity and never writes those tables.
- **Application tables** below live in the application schema and reference the auth user id as an opaque `auth_user_id text`.

## Entities

```sql
-- All ids are uuid DEFAULT gen_random_uuid(); all tables carry
-- created_at/updated_at timestamptz NOT NULL DEFAULT now().

organizations (
  id uuid PK,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  deleted_at timestamptz NULL            -- soft delete
)

organization_members (
  organization_id uuid FK -> organizations ON DELETE CASCADE,
  auth_user_id text NOT NULL,            -- Neon Auth identity
  role text NOT NULL CHECK (role IN ('owner','admin','member','viewer')),
  PRIMARY KEY (organization_id, auth_user_id)
)

sites (                                   -- a.k.a. projects
  id uuid PK,
  organization_id uuid FK NOT NULL,
  name text NOT NULL,
  country_code text NOT NULL,            -- data, never hardcoded logic
  deleted_at timestamptz NULL,
  UNIQUE (organization_id, name)
)

scenarios (
  id uuid PK,
  site_id uuid FK NOT NULL,
  name text NOT NULL,
  UNIQUE (site_id, name)
)

assumption_sets (                         -- versioned, append-only
  id uuid PK,
  scenario_id uuid FK NOT NULL,
  version int NOT NULL,
  data jsonb NOT NULL,                    -- tariffs, currency, emissions factors…
  UNIQUE (scenario_id, version)
)

calculation_runs (                        -- IMMUTABLE once written
  id uuid PK,
  scenario_id uuid FK NOT NULL,
  assumption_set_id uuid FK NOT NULL,
  engine text NOT NULL,                   -- 'browser-preview' | 'server'
  engine_version text NOT NULL,
  inputs jsonb NOT NULL,
  outputs jsonb NULL,                     -- or object-storage reference
  status text NOT NULL CHECK (status IN ('queued','running','succeeded','failed','cancelled')),
  requested_by text NOT NULL              -- auth_user_id
)

uploaded_assets (
  id uuid PK,
  organization_id uuid FK NOT NULL,
  object_key text NOT NULL UNIQUE,        -- random, never user-derived
  content_type text NOT NULL,
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  scan_status text NOT NULL DEFAULT 'pending'
)

audit_events (
  id uuid PK,
  organization_id uuid FK NOT NULL,
  auth_user_id text NOT NULL,
  action text NOT NULL,
  subject_type text NOT NULL,
  subject_id uuid NULL,
  metadata jsonb NOT NULL DEFAULT '{}'
)
```

## Tenant isolation

- Every org-scoped table carries `organization_id`; every query filters by it, derived from the session membership — never from client input.
- Enforcement lives in one policy module (`can(actor, action, resource)`); route handlers may not touch org tables directly.
- Postgres RLS is a candidate second layer once the query path (Drizzle vs. Data API) is chosen.

## Indexes (for expected access paths)

- `organization_members (auth_user_id)` — "my organizations" on every request.
- `sites (organization_id) WHERE deleted_at IS NULL` — dashboard listing.
- `scenarios (site_id)`, `assumption_sets (scenario_id, version DESC)`.
- `calculation_runs (scenario_id, created_at DESC)` — run history; `(status) WHERE status IN ('queued','running')` for workers.
- `audit_events (organization_id, created_at DESC)`.

## Pagination

Cursor pagination everywhere (`created_at, id` composite cursor); no `OFFSET` on unbounded sets; server-enforced max page size (default 50).

## Deletion, immutability, retention

- Soft delete (`deleted_at`) for organizations and sites (user-recoverable); hard delete via scheduled purge after retention window (proposed 30 days).
- `calculation_runs` are append-only: no UPDATE of `inputs`/`outputs` after `succeeded`/`failed`; corrections create a new run. Enforce with a trigger or revoked UPDATE privileges.
- Audit events are append-only, retained ≥ 1 year.

## Migrations, rollback, backups

- Recommended tool: **Drizzle ORM + drizzle-kit** (TypeScript-native, works with Neon pooled/unpooled). Decision pending confirmation — do not install until the query approach is agreed.
- Migrations run against `DATABASE_URL_UNPOOLED`; app traffic uses pooled `DATABASE_URL`.
- Forward-only migrations; "rollback" is a new corrective migration. Destructive changes require a two-step expand/contract.
- Backups: Neon point-in-time restore + branch-based restore drills before launch; verify restore quarterly.

## Blocked

Creating actual migrations is **blocked** on: confirmation of Drizzle as the tool, and an agreed first feature (site profile) that needs persistence.
