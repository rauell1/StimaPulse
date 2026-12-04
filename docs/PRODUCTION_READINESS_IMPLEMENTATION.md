# Production readiness implementation and rollout

5 October 2026. Candidate branch: `test,ci`. The seven implementation areas are represented in code; provider-backed acceptance is still required. Do not describe the candidate as production certified.

## 1. Release baseline

- Builds now compile only. `db:release` applies migrations and checks ledger/schema; seeding is an explicit operation.
- `database-release.yml` serializes manual migrations on main using the `production-database` environment. Configure that environment's direct owner connection, reviewers and allowed branch before using it. Its existence alone does not prove approvals are enforced.
- CI runs on main and `test,ci`. Production-deployment verification is restricted to main. Historical SQL changes/deletions block CI; migration checks distinguish CRLF and unknown hashes without recommending blind reapplication.
- `.env.example` is normalized to plain UTF-8/LF and documents new control variables.
- Production dependency advisories are blocking and patched Sharp/source-map-js versions are pinned. The braces advisory in the Next lint-tooling chain was removed on 2026-10-17 by overriding that plugin's fast-glob with tinyglobby, so the dependency job now has no exceptions: any high or critical finding in production or development dependencies blocks it.
- Git access was available; the GitHub API returned Forbidden. Repository protection settings and remote check results could not be managed/verified here.

## 2. Durable jobs

Migration 0030 introduces an internal RLS-protected outbox and usage/erasure/receipt tables. Application server access requires appropriate internal database privileges; authenticated end-user SQL has no policies granting direct access to these control tables.

Run/study creation and outbox intent are in the same Neon HTTP batch transaction. Publication failures leave pending work. Dispatch uses bounded batches, a dispatch lease, acknowledgement tracking and delayed republishing. Workers claim atomically with a five-minute lease and five-attempt budget. Result writes are fenced by attempt identity, lease and active organization. An expired worker cannot overwrite a recovered result. Authoritative result persistence atomically records its event and report intent.

Engine/input failures are terminal; database/publication interruptions can retry. Exhausted runs/studies are marked failed. Report object names include attempt IDs so stale attempts cannot overwrite a newer private artifact; failed publication is fenced and stale objects are deleted where possible. A process crash between Blob upload and database publication can still leave an orphan object. Audit/prune orphan storage during the recovery drill; it is not proof of exactly-once external execution.

The reconciliation route also resumes pending erasures and expires completed erasure markers after 30 days. Both schedules are managed in cron-job.org; `vercel.json` contains no Vercel cron jobs. Configure these external jobs with GET requests and the header `Authorization: Bearer <CRON_SECRET>` (the same secret as the production Vercel environment variable):

| Job | URL | Schedule |
| --- | --- | --- |
| Job reconciliation | `https://stimapulse.com/api/cron/reconcile-jobs` | Every 30 minutes (`*/30 * * * *`); see docs/OPERATIONS_EMAIL_ALERTS.md |
| Daily maintenance | `https://stimapulse.com/api/cron/daily-maintenance` | Daily at 02:00 UTC / 05:00 Africa/Nairobi |

Set the daily job timezone explicitly in cron-job.org. Redeploy after setting `CRON_SECRET`. Enable failure notifications. Before enabling each schedule, test the deployed endpoint and confirm an HTTP 200 JSON response; an HTML page, even with HTTP 200, does not confirm execution. Do not also schedule these jobs in Vercel. Configure monitoring for missed scheduler heartbeats, not merely successful HTTP calls.

## 3. Monitoring and operations

- `/api/operations/status` exposes aggregate queue/lease/scanner/maintenance state under a dedicated `OPERATIONS_MONITOR_TOKEN`, with compatibility fallback to `CRON_SECRET`. Prefer a separate 32+ character random token for read-only monitoring.
- Admin health shows queued, exhausted and expired jobs and oldest backlog age. The signed dispatcher records its heartbeat.
- Verified platform administrators can retry exhausted jobs via `POST /api/operations/jobs/retry` with `{ "id": "<outbox UUID>" }`. Retries are audited and cannot revive deleted organizations or successful jobs. Domain failures requiring new inputs use the normal new-run/new-study flow.
- `scripts/scan-worker/stimapulse-scan.service` provides a supervised Linux worker configuration. On a dedicated host, provision the unprivileged account, Node 24, the scripts under `/opt/stimapulse`, and a supported ClamAV daemon with freshclam. Keep clamd bound to loopback, stream limits at least the upload maximum and definition updates supervised. Put application origin and the 64+ character scan token in `/etc/stimapulse/scan-worker.env`, root-owned mode 0600. Review service paths for the host before installation.
- Connect existing structured logs to the selected collector. Poll the protected status route from an independent monitor; configure owners, notification destinations, retention and incident runbooks. Hosting/collector configuration and a real alert delivery/resolution drill have not been performed here.

## 4. Quotas and AI cost

- Conditional counter reservations and idempotent reservation IDs enforce authoritative-run and optimization capacity within the same transaction as creation/outbox. Migration 0030 initializes today's counters from existing runs/studies.
- Upload token requests reserve both a daily request allowance and a conservative maximum-transfer allowance in an atomic batch. These are transfer controls, not an independently measured total-storage subscription quota. Issued but unused tokens retain capacity; do not claim exact consumed bytes.
- Chat, document extraction and the retained heavy-analysis helper reserve AI cost before provider calls. Configure integer `AI_INPUT_MICROUSD_PER_MILLION_TOKENS`, `AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS` and `AI_DAILY_BUDGET_MICROUSD`. One USD is 1,000,000 micro-USD. Pricing must upper-bound every enabled model/endpoint and be reviewed when model bindings change. Missing pricing disables new paid calls with an availability error.
- UTF-8 byte bounds plus system/tool framing and maximum output tokens produce conservative reservations. SDK automatic retries are disabled on these calls. Confirmed usage settles atomically; concurrent duplicate settlements cannot double-refund. Interrupted/unknown usage stays reserved. Unexpected provider usage above the reservation requires a pricing/bounds investigation and stays conservatively charged.
- Daily run limit: 50; studies: 20; upload tokens: 100 with a 512 MiB transfer reservation ceiling. Treat these defaults as operational limits, then size them from staging workload evidence before launch. Usage reservations/counters expire after 90 days. Define and review consent-receipt retention with the privacy owner before launch.

## 5. Recovery

Backup tooling now refuses malformed manifests, writes manifests atomically, restricts local backup-file permissions, distinguishes last complete backup from an attempted backup, verifies already-present object bytes and exits nonzero for missing referenced backups. It never overwrites a differing live object silently.

`node --env-file=.env.local --import tsx scripts/export-blob-references.ts <private-output-file>` exports active upload/report/water-document keys. Use the current authoritative reference/deletion state when pruning or recovering, not an old restored database alone: restoring a pre-erasure database can otherwise resurrect customer data. Preserve independent deletion evidence for the full backup/PITR retention window and include it in the live drill. The code does not create a separate offsite deletion-journal service.

Use isolated database and Blob targets for the drill. Record the snapshot time, current deletion roster, manifest/checksums, restored object authorization/scan state, measured RPO/RTO and compatible application commit. Existing local fixtures and earlier database PITR evidence do not establish a live paired Blob/database restore. Prove rollback with an actual prior application release; keep migration 0030 installed during a compatible application rollback. A database migration downgrade is not the default recovery action.

## 6. Decision evidence

New authoritative runs/studies require a source URL, reviewer identity, review date and bounded tariff validity dates. Source evidence lives in the immutable input JSON; future/expired/older-than-90-day reviews and currency mismatches are refused. Execution checks evidence again. Preview inputs remain usable without authoritative evidence. Older jobs lacking this evidence must be recreated after review; do not manufacture historical provenance.

A review checkbox records the authenticated reviewer's attestation, not independent regulatory verification. Have a domain reviewer approve rates, taxes, surcharges and validity windows against actual sources before publishing authoritative conclusions.

The formerly placeholder tariff importer now validates reviewed JSON, checks an active owner/admin reviewer, persists immutable organization tariff versions and audit events atomically, and rejects duplicate versions. Run with `--file=... --organization=<UUID> --approver=<authUserId>` and the direct connection. Importing does not silently replace rates in existing scenarios.

Unknown FX currencies no longer default to USD-equivalent rates. Cross-currency catalog clones are marked draft benchmark estimates. Maintenance accepts only complete, recent, timestamped live FX feeds, preserves the previous cache on failure and bounds TTL by source age. Tariff cache metadata retains the actual source review date rather than claiming a new review on every cron run. These changes do not introduce a reviewed FX trading/settlement service.

An analytical grid-only reference checks 8760 kWh, monthly demand billing and discounted cashflows including minor-unit rounding. Existing engine fixtures provide additional regression coverage. Independent numerical sign-off across all supported physics/financial cases and production tariffs remains outstanding. Unimplemented scientific services remain unavailable.

## 7. Privacy and final acceptance

- The root layout mounts one privacy provider. Analytics uses that choice and rechecks current policy/consent before every event; withdrawal blocks events even after SDK loading. Cookie Preferences remains accessible on every page.
- Consent logs contain real browser choices, no demo rows or fabricated IPs. Browser scans do not pretend to know cookie expiry, Secure or SameSite flags.
- No fake TC string, registered CMP identity or vendor-consent signal is emitted. UI states that a validated CMP is required; generated policies are templates requiring review.
- The receipt API requires a session, same-origin POST, bounded strict input and shared rate protection. Identity and timestamps come from the server. Private reads return only the current user's latest choice. Browser changes use the current policy version; pending withdrawals are retained/retried and cannot be replaced by stale server grants. Polling/tab focus propagates confirmed choices across sessions. Local visitor choices and server receipt acceptance remain different evidence.
- Account erasure immediately fences cached application sessions and sole-member organization work, revokes provider sessions, retains durable request/checkpoint state, deletes Blob objects before their references, and resumes provider cleanup after app erasure. Each bounded attempt retains remaining work for retry; completed ledger email is removed. Exhausted erasures require operator investigation. Shared-organization succession, contractual retention of commercial records, provider-specific schemas and racing membership changes need staging review; do not claim blanket regulatory compliance from tests.

## Required rollout order

1. Resolve or formally disposition the audit advisory; verify GitHub protections and remote checks.
2. Provision an isolated Neon branch and staging app. The user supplied a Git branch name only; no live database target was authorized/identified for this candidate.
3. Run migration preflight for duplicate `(organization_id,name,version)` tariff rows; investigate duplicates before adding the unique index. Rehearse all pending migrations, including 0029 and 0030, using the migration owner. Validate Neon function ownership/grants and end-user roles through the real identity path.
4. Configure AI pricing/budgets, monitor/cron/scan tokens, queue bindings, scanner hosting and schedules in staging. Apply migrations before deploying this candidate: session fencing reads the new erasure table.
5. Run authenticated browser/load/failure tests, alert delivery, paired restore and rollback, numerical review and erasure/consent network checks. Record actual evidence and disabled features.
6. Only after acceptance, apply target database migrations through the serialized release process, deploy the same tested commit and run production smoke/ledger/schema checks. Keep rollback instructions and an incident owner available.

This candidate has not applied live migrations, deployed infrastructure, delivered operational notifications or performed production writes. `test,ci` is a review/testing branch; merging to main before step 3/4 could deploy code that expects absent tables.

## Local validation evidence

The candidate passed 884 unit tests (29 optional/provider integration cases skipped), 15 real local PostgreSQL integration tests, and 18 script tests. PostgreSQL cases exercise concurrent quota admission, duplicate settlement, lease recovery, publication recovery, result persistence and end-user RLS/erasure denial. The local database is disposable; these results do not establish Neon provider acceptance. Lint, type checking, production build and schema-generation drift checks also passed locally. See rollout order above for the remaining live gates.

## Failed background job recovery

Environment Health lists up to 50 failed jobs, including the workspace, operation,
record ID, execution/delivery attempt counts and the saved calculation failure code.
Some historical failures have no detailed code: use the record ID in Vercel and
QStash logs; do not infer that every failure is a provider outage.

After correcting the cause, confirm the checkbox and select **Retry job**. The
server requires the verified allowlisted administrator and a sign-in within 30
minutes, validates same-origin requests, checks the underlying record is eligible,
and resets the job with an audit event. The one-minute reconciliation cron delivers
it; queued status does not mean execution succeeded. Missing/deleted or completed
records cannot be retried, and successful artifacts are not recreated.

Reconciliation closes a stale failed delivery only when a successful or cancelled
underlying operation (or completed JSON artifact) is independently stored. Actual
failed operations remain visible. No bulk reset or health-status bypass is used.
