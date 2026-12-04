# Recovery and operations procedures

Updated 2026-09-29. Evidence and dates are recorded in LAUNCH_READINESS_EVIDENCE.md. No
production restoration is authorized by this document. Database, application and
object-storage recovery are separate capabilities and are verified separately.

For step-by-step incident response that points into these procedures, see
[runbooks/README.md](./runbooks/README.md).

## Production database identity

| Item | Value |
| --- | --- |
| Neon project | `StimaPulse` (`odd-scene-22777380`), AWS US East 1 |
| Production branch | `production` (`br-noisy-surf-awwdoy3r`), the project's default branch |
| Production compute endpoint | `ep-shiny-breeze-awzuydzm` (direct host; the pooled host adds `-pooler`) |
| Migration state | 2026-10-17: all 39 migrations applied (latest `0038_launch_private_records`), `db:schema-check` clean (55 tables) |

Other branches in the project (development, preview and rehearsal branches) are
**not** production. `db:check` and `db:schema-check` print their target host;
before treating a result as production, confirm in the Neon Console
(**Branches → production → Computes**) that the host's endpoint ID belongs to
`br-noisy-surf-awwdoy3r`. On 2026-10-17 a check against endpoint
`ep-late-king-awm3lghx` (a non-production branch) showed all 39 migrations and a
clean schema; that result says nothing about production.

## 1. Database recovery (Neon point-in-time)

Verified 2026-09-28 on a disposable branch; see the ledger. Neon Free history was 21,600
seconds (six hours) at that time; re-check the project's current history setting before
relying on it, because it bounds the achievable recovery point.

1. Record project (`odd-scene-22777380`), production branch (`br-noisy-surf-awwdoy3r`), plan, history window and the target timestamp.
   Use read-only access; redact credentials.
2. Create a disposable branch from the production parent at the chosen timestamp within
   existing free capacity. Source and target identifiers must differ. Never connect the
   production app to it and never restore over production.
3. Check `drizzle.__drizzle_migrations` count, key table counts and foreign-key integrity.
4. Record elapsed recovery time and achieved recovery point, then delete only that branch.

A database restore does not bring back deleted Blob objects (section 3).

## 2. Application rollback

Precondition: the target deployment must contain the security controls (real scanning,
quarantine, impersonation refusal, billing disabled). Never roll back to b807515 or
earlier, which predate those fixes.

1. Before each release record the current production deployment and commit
   (`/api/health` returns `commit`).
2. In Vercel, use Instant Rollback / `request_rollback` to the recorded deployment. This
   re-points the production alias; it does not run migrations.
3. Verify `/api/health` reports the rollback commit, `/api/ready`, sign-in, a workspace
   read and a quarantined-download refusal.
4. Database compatibility: migrations are additive. Migration 0028 (heartbeats,
   `ai_data_use`) and 0026/0027 are ignored by older code, so rolling back the
   application alone is safe. Never run down-migrations automatically.
5. Roll forward by promoting the fixed deployment again.

Status: procedure documented; a production alias rollback drill has not been executed
(it would disrupt customer traffic). A preview-only drill is possible when the owner
schedules it.

## 3. Object storage (Vercel Blob) backup and recovery

A strictly disposable round-trip probe is now available:
`node scripts/blob-backup/restore-drill.mjs --confirm-disposable-only`.
See EXTERNAL_USER_LAUNCH.md for scope and evidence requirements. It selects only its own
randomly generated key; it does not restore or delete customer objects. Provider-backed
execution remains separate from the passing local tool tests.


Vercel Blob offers no versioning or point-in-time restore, and deleted objects are gone.
`scripts/blob-backup/blob-backup.mjs` provides an owner-controlled, content-addressed
copy on the owner's machine:

- `backup --dir D [--prefix uploads/]`: pages through the store, copies new/changed
  private objects, writes `manifest.json` (pathname, SHA-256, size, content type).
- `restore --dir D --referenced keys.txt [--dry-run]`: re-uploads only objects the database
  still references, to the same pathname, then re-downloads and verifies SHA-256.
  Erased customers' objects are never resurrected.
- `prune --dir D --referenced keys.txt`: deletes backup copies of objects no longer
  referenced, so erasure also reaches this backup.
- `verify --dir D`: re-hashes every copy.

`keys.txt` = `select object_key from uploaded_assets where deleted_at is null` plus report
and water-document keys, exported read-only. BLOB_READ_WRITE_TOKEN comes from the owner's
own environment and is never written to the backup directory. The backup directory holds
customer documents: keep it on an encrypted disk, and run `prune` after erasures.

Status: tool implemented and tested against an in-memory store (backup, deletion, verified
restore, erasure-aware restore/prune, corruption detection). A live disposable-object drill
was NOT performed: the cloud session's network policy blocks blob.vercel-storage.com and
the sensitive Blob token is intentionally not retrievable. Owner action: run the drill in
section 5 once from the owner's PC.

## 4. Operational signals and notification

### Calculations stuck waiting to start

Queued/interrupted authoritative calculations have a 15-minute deadline when
no worker holds a live lease. Recovery runs before job dispatch in both inline
and QStash modes, on the signed-in project page and before requesting another
calculation. It marks the run failed with a plain retry message and closes its
outbox entry atomically. Active leased workers, completed runs and cancelled
runs are preserved. An explicit administrator retry records a new deadline.

Stop calculation atomically cancels the run and closes delivery intent, revoking
the worker's attempt token so a late result cannot overwrite cancellation.
Interrupted inline executions are marked failed immediately when the request
can still write to the database; killed requests are recovered on the next
project refresh or reconciliation. Saved inputs and completed reports are kept.

In QStash mode, the authorized calculation request also registers a Next.js
post-response execution callback. Local execution and queue publication start
independently after the response, so a slow publisher cannot delay local work.
Both execution paths use the same atomic worker lease, so only one attempt can calculate and
commit results. The organization-scoped project page schedules the newest
active run for the same recovery on refresh. Its serverless duration is 60
seconds. No additional run or quota reservation is created by recovery.
Recovery respects the persisted retry deadline, including during five-second
page polling. Publication failures emit the batch-level `jobs.dispatch_failed`
event without attributing unrelated jobs to the current run; transient local
recovery failures emit `authoritative run recovery failed` and leave durable
intent available for retry. Refresh a waiting project after deploying this
change. A run already expired after the 15-minute deadline needs a new request.

If a retry also fails, check the deployed execution configuration rather than
repeatedly creating runs. For QStash, verify `BACKGROUND_JOBS_MODE=qstash`, the
production `APP_BASE_URL`, QStash publish/signing credentials, and worker delivery
logs. Keep `/api/cron/reconcile-jobs` scheduled **every 30 minutes** in cron-job.org
with the bearer `CRON_SECRET`. The twice-monthly tariff scan is a separate job and
does not dispatch calculations. Never paste credentials into support messages.

No database migration is required for this recovery behavior.

- `/api/health`: process liveness and deployed commit only.
- `/api/ready`: configuration and database readiness.
- `/api/operations/status` (Bearer CRON_SECRET, no-store): HTTP 503 with `reasons` when
  any of these hold: `scanner_offline_with_pending_files`, `scanner_engine_unavailable`,
  `scanner_reporting_errors`, `scanner_definitions_stale`, `overdue_scans`,
  `recent_failed_scans`, `interrupted_analyses`, `recent_failed_analyses`,
  `maintenance_failed`, `maintenance_overdue`. Scanner liveness comes from worker
  heartbeats, not from an empty queue.
- Admin health page shows the same scanner and maintenance state; configured credentials
  are labelled "configured (not verified)", never "ok".
- Daily maintenance records its outcome (and failing task names) as a heartbeat.
- Notification path (owner's local-only choice): the scan worker raises a Windows toast
  and writes `notifications.log` on unhealthy/recovered transitions. This works only
  while the PC is on and signed in. No external uptime monitor or alert recipient exists;
  when the PC is off nobody is notified and files stay quarantined. External alerting
  requires an owner-supplied monitor and recipient polling `/api/operations/status`.
- Interrupted analyses: while the worker is online, each idle poll resumes one stranded
  analysis (never started, or lease older than 240 s) through the same atomic claim and
  three-attempt budget. Provider failures remain `failed` for a user retry. When the PC is
  off, users can still retry manually.

## 5. Owner-run drills (cannot be executed from the cloud session)

1. Windows scanner: sign out/in, confirm the task starts; stop clamd, confirm a toast and a
   `notifications.log` entry, and that `/api/operations/status` reports
   `scanner_engine_unavailable`; start clamd, confirm recovery and a scanned test PDF.
2. Blob: upload a disposable synthetic PDF in a disposable workspace, run `backup`, delete
   that one object with the Vercel CLI, run `restore --dry-run` then `restore` with a
   keys file containing only that key, confirm the SHA-256 and a successful app download,
   record timings, then delete the disposable workspace and run `prune`.
3. Application rollback: on a preview deployment, or in a scheduled window, roll back to
   the previous verified deployment and forward again, recording both commits.
