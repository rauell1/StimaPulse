# Production readiness implementation plan

Prepared 5 October 2026. Baseline: security commit `e4d6e26`, merged into main.

## Goal and current limits

Make the existing production workflows recoverable, observable, cost-bounded and reproducible. Deliver evidence that tenant isolation and recovery work with the deployed services before expanding the product.

The urgent security changes passed local build, lint, type and test checks. Migration 0029 has been tested on disposable PostgreSQL, but its production Neon roles and identity path remain unverified. Remote CI and deployment were not verified in this session. The user's database and checkout previously matched through 0028. Production dependencies were clean in the last audit; a high-severity development-tooling advisory still failed the full audit. Recheck these facts when implementation starts.

Existing foundations include QStash publication/retries/deduplication, atomic scan and analysis claims, structured logging, health/readiness routes, admin health/usage pages, backup tooling and tariff provenance fields. Extend those mechanisms rather than build parallel systems. Existing database PITR evidence does not establish a tested Blob restore or application rollback.

## Delivery order and ownership

| Phase | Scope | Suggested owner | Planning estimate | Release condition |
| --- | --- | --- | --- | --- |
| 0 | Migration, dependency gate and release controls | Backend + release owner | 2-4 engineering days | Real-role security checks and CI pass |
| 1 | Durable jobs and monitoring | Backend + operations | 6-10 days | Failure injection recovers work and raises alerts |
| 2 | Atomic quotas and cost budgets | Backend | 3-5 days | Concurrent requests cannot exceed configured limits |
| 3 | Blob restore and rollback drills | Operations + backend | 3-5 days | Recorded recovery meets agreed targets |
| 4 | Tariff/FX freshness and numerical validation | Domain reviewer + backend | 5-8 days | Authoritative outputs have reviewed evidence |
| 5 | Privacy completion and release acceptance | Backend + product/privacy reviewer | 4-7 days | Erasure, consent and critical journeys pass |

These are effort estimates, not promised dates. Allow additional elapsed time for provider access, independent review and staging observation. With one engineer, expect roughly 5-8 working weeks; numerical review and recovery drills can overlap once their prerequisites exist. Prioritize phases 0-3 before broad rollout, and phase 4 before advertising authoritative financial decisions. Phase 5 is required before claiming complete privacy workflows.

## Phase 0: establish a safe release baseline

### 0.1 Verify migration 0029 on Neon

1. Create an isolated Neon branch from the intended release database. Confirm its endpoint without logging credentials. Record the commit, pre-migration ledger and schema check.
2. Load the direct branch connection explicitly when running migration scripts. Do not assume standalone Drizzle/tsx loads `.env.local`.
3. Apply 0029 with the migration owner. Inspect function ownership, fixed search paths, execution grants, `authenticated` permissions, and table ownership/BYPASSRLS. Use Neon's real `auth.user_id()`; never install the CI identity shim on Neon production.
4. Test owner, admin, member, viewer, supplier, outsider and suspended/deleted-organization access. Cover direct SQL and server APIs separately: a privileged application connection still requires application authorization.
5. Exercise organization switching for API requests, two-user logout/login followed by offline navigation, supplier invitation/quotation submission, and legacy optimization refusal.
6. Record the compatible application version and recovery procedure. Rehearse migration/application ordering; ensure an old application rollback cannot bypass the new policies.

Acceptance: unauthorized reads/writes fail; viewers cannot mutate; suppliers only see permitted quotes; legitimate workflows pass; migration/schema checks are clean. Then apply to the target database under the documented release process.

### 0.2 Resolve the dependency audit honestly

- Capture fresh full and production-only audit reports and identify the exact advisory dependency paths.
- Prefer a compatible upstream patch. If unavailable, evaluate replacing the affected lint/glob dependency chain, with lint/build verification and maintained package provenance.
- Do not downgrade Next's ESLint configuration across major versions blindly or hide findings with an audit-level change. If remediation is unavailable, document the advisory, actual exposure, compensating controls, owner and expiry for an explicit release exception. An exception is not a clean audit.
- Verify required GitHub checks and protections with an account that can access the repository API. Require pull requests and passing checks for future releases.

### 0.3 Separate build and database release operations

`npm run build` currently migrates, builds and seeds. Change it to compile only. Put migrations in an explicit serialized release step using the direct owner connection; make catalog/seed updates explicit and idempotent. Runtime credentials must not be migration-owner credentials where a narrower application role is practical.

Require immutable applied SQL, LF checkout endings and migration/schema checks. Improve `check-migrations.ts` to distinguish missing hashes, unknown database migrations and line-ending differences instead of recommending reapplication for every mismatch. Do not rewrite database ledger hashes automatically.

Acceptance: a build cannot mutate a database; only one release migration runs at a time; preview builds cannot target production; CI detects schema drift and migration-file changes.

## Phase 1: durable jobs and useful monitoring

### 1.1 Close the database-to-queue dispatch gap

Focus on `src/lib/jobs/{authoritative-runs,optimization,report-artifacts}.ts` and their request handlers/workers.

- Add an outbox table: event ID, organization, job type, entity ID, generation, creation/next-attempt times, dispatch attempts, dispatch lease and sanitized error. Enforce a unique logical operation key.
- Persist the business record and its outbox event in one database transaction. For the Neon HTTP path, use an atomic SQL statement/CTE or supported noninteractive batch; do not introduce unsupported interactive transactions.
- A scheduled dispatcher claims due events, publishes with deterministic QStash deduplication IDs and marks them dispatched only after acknowledgement. If publication succeeds and acknowledgement persistence fails, another delivery is safe.
- Retain existing QStash signature validation and restrict payloads to IDs. Workers reload trusted tenant/status data from the database.

Acceptance: killing the request after database commit but before publication does not lose work; publication outages recover after service restoration; duplicate dispatch does not duplicate domain results.

### 1.2 Add leases, fencing and reconciliation

Use the existing scanner/analysis mechanisms as design references; audit their coverage rather than replace them wholesale.

- Track attempt ID, lease expiry, attempt count and next eligible retry for applicable workers. Claim atomically. Renew leases for genuinely long operations.
- Publish completion only when the attempt ID still owns the lease. A stale worker must never overwrite a newer result. Use deterministic artifact keys or unique logical-result constraints and reconcile orphaned Blob uploads.
- Retry transient timeouts/provider outages with bounded exponential backoff and jitter. Treat invalid input and missing permission as permanent failures. Preserve successful results.
- Reconcile expired leases and undispatched queued work on a schedule. Stop at the attempt budget and expose an audited, authorized retry action.

Acceptance: concurrent delivery has one active winner; stale attempts cannot publish; crashes recover; exhausted jobs show a clear status rather than a permanent spinner. Provider calls may occur more than once after ambiguous failure; ensure result persistence and billing/accounting are idempotent without claiming exactly-once external execution.

### 1.3 Connect signals to operations

Extend `src/lib/observability/telemetry.ts`, the admin health/usage pages, `/api/health`, `/api/ready`, and operational heartbeats.

- Connect existing structured logs to a production collector with agreed retention/access. Correlate request, job, attempt and release IDs. Exclude raw documents, chat text, credentials and sensitive payloads.
- Measure request errors/latency, oldest queued/outbox age, expired leases, failure/retry counts, scanner heartbeat age, scan backlog, external service availability and AI cost.
- Keep liveness cheap. Readiness probes should use bounded checks and avoid leaking dependency credentials or detailed internal errors publicly.
- Put the scanner on supervised, restartable hosting with pinned definitions, scoped credentials and an external heartbeat check. Preserve its existing private-upload access rules.
- Configure alerts with owners and runbooks. Initial staging thresholds: scanner heartbeat absent for 5 minutes, dispatch backlog older than 5 minutes, and 5xx above 2% over 10 minutes with at least 100 requests. Adjust to measured workload before production. Collectors need an independent uptime check.

Acceptance: simulated scanner/queue/provider failures raise and resolve real alerts; operators can locate affected jobs and safely recover them. Configure alert destinations during implementation; this plan does not send messages to anyone.

## Phase 2: enforce quotas and cost budgets atomically

`src/lib/security/quotas.ts` currently counts existing runs before allowing another. Shared database counting avoids process-local divergence but does not prevent concurrent requests from all seeing spare capacity.

- Inventory every cost-bearing path: authoritative runs, optimization/reruns, uploads, document analysis and assistant requests. Include API, UI and worker entry points.
- Add organization/window/resource counters and an idempotent reservation ledger. Use conditional updates or UPSERTs that reserve capacity only if the limit permits it. Persist reservation and associated job/outbox creation atomically.
- Separate request limits, byte/storage limits and monetary budgets. Use UTC windows already established by the quota helper. Reserve before external calls; settle actual usage once and release unused reservations after terminal failure.
- For AI, set explicit maximum output tokens and reserve a documented worst-case cost from a reviewed model pricing table. Reconcile provider usage; block paid operations when the budget system is unavailable while permitting safe reads.
- Distinguish quota exhaustion (429 with reset/retry information) from control-service failure (503). Audit approved limit changes. Display reserved, consumed and remaining capacity on the existing usage page.

Acceptance: with 49/50 capacity consumed, a burst of 20 requests admits at most one new operation; duplicate requests charge once; retries do not double-charge; two organizations remain independent; interrupted reservations reconcile; clock-boundary tests use the intended UTC window.

## Phase 3: prove recovery and rollback

- Agree RPO/RTO from business needs before selecting storage cadence. Proposed initial targets for evaluation: database RPO <=15 minutes, Blob RPO <=24 hours, full-service RTO <=2 hours. These are unproven targets and require provider/cost review.
- Extend `scripts/blob-backup/blob-backup.mjs` with a versioned manifest containing object identity, organization association, size, checksum and backup timestamp. Store backups in a separate failure domain with restricted access and protected retention.
- Define how deletion/tombstones propagate into backups and expire; recovery must not permanently resurrect erased users or revive quarantined assets.
- Rehearse a paired database/Blob restoration on isolated infrastructure using a compatible manifest. Validate checksums, private-object authorization, scan state, record references and representative reports. Prevent duplicate outbound jobs during recovery.
- Rehearse application rollback using an actual previous release and expand/contract schema compatibility. Validate auth, organization switching, uploads and queued work afterwards.
- Record measured loss, recovery duration, failures and operator instructions. Schedule subsequent drills and verify backup freshness independently.

Acceptance: another operator can execute the runbook; private files remain private; restored records reference valid objects; measured RPO/RTO meet the agreed targets. A backup upload or database-only PITR exercise does not satisfy this gate.

## Phase 4: make decision evidence current and independently checked

Extend `src/domain/tariffs.ts`, tariff import scripts and the existing immutable optimization snapshots. Tariff profiles already have source, review and effective-date fields; enforce those in publication and execution.

- Inventory supported regions/utilities, tariff classes, taxes, export rules and FX conversions. Identify production values still based on demos, stale sources or unsupported assumptions.
- Publish immutable reviewed versions with source URL/document checksum, validity interval, reviewer and status. Reject future/expired/unreviewed versions for authoritative calculations; retain a clearly labelled exploratory route where useful.
- Give FX entries source currency, target currency, rate date, source and precision. Define per-data-source freshness rules rather than one universal expiry. Alert ahead of expiry.
- Snapshot tariff/FX version IDs, cost provenance, model/engine versions and input hashes in results and report artifacts. Changes to a source create new decisions; they never silently alter historical results.
- Build independently calculated reference cases covering energy conservation, demand charges, time-of-use coverage, tax/surcharge ordering, battery limits, exports, degradation, currency minor units and financial discounting. Have a domain reviewer agree tolerances and sign off.
- Leave unavailable scientific routes disabled. If enabling them, implement a versioned web-to-service sizing contract, explicit units, timeouts, bounded resources, authentication and independent numerical checks. Solver dispatch output is not automatically a sizing recommendation.

Acceptance: every authoritative result resolves to an immutable evidence set; stale evidence prevents publication; a historical run reproduces after catalogs change; independent cases meet documented tolerances; unsupported services cannot return apparent success.

## Phase 5: privacy completion and final acceptance

- Audit `src/features/privacy-consent` against actual browser/network behavior. Remove fabricated scanner/receipt results and simulated compliance claims. Persist authenticated, minimal consent receipts with policy version, purpose/category, timestamp and withdrawal; do not claim a valid TCF implementation from placeholder encodings.
- Turn account erasure into a resumable operation with checkpoints, bounded retries and evidence of external cleanup. Immediately fence access and job claims for an organization/user being erased. Guard races with running workers and include backup-retention behavior.
- Keep receipts/audit retention minimal and documented; authorize administrator access. Verify withdrawal takes effect across sessions without silently re-enabling optional trackers.
- Run staging browser journeys for roles/tenant isolation, sign-out/offline behavior, upload-to-scan-to-analysis, supplier quote concurrency, optimization provenance and private report downloads. Use realistic sanitized fixtures.
- Run representative load and disruption tests against staging: upload size limits, expected request concurrency, queue drain time, scanner capacity, token budgets and external-provider degradation. Compare measured latency/error/cost to agreed release targets.
- Produce a release evidence bundle with commit, migration/role checks, audit disposition, test reports, alert drill, restoration/rollback measurements, numerical sign-off and remaining disabled features.

Acceptance: interrupted erasure resumes without regaining access; consent UI corresponds to recorded/browser behavior; no cross-tenant leakage under concurrency; production bindings are verified without exposing secrets; the release owner approves the evidence bundle.

## Implementation packaging and definition of done

Use reviewable PRs in this order: (1) release controls/audit and migration checks; (2) outbox and dispatcher; (3) worker leases/recovery; (4) operational alerts/admin status; (5) atomic quota reservations; (6) recovery tooling/runbooks; (7) data freshness/numerical validation; (8) privacy completion and release evidence. Each schema change gets a new immutable migration and a rehearsal on an isolated branch.

Each PR includes the concrete failure it fixes, compatibility/rollout details, meaningful verification and recovery instructions. Do not weaken existing checks to achieve a green status. Local tests establish code behavior; provider-backed staging evidence establishes deployment behavior. Track blocked external evidence as blocked, with an owner, rather than marking it complete.

Production readiness is reached when the applicable gates above pass, alerts and recovery have named owners, and enabled product claims match validated behavior. Reassess readiness after material infrastructure, pricing, model or data-source changes.
