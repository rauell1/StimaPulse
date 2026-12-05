# Operations error emails

The protected `/api/cron/monitor-operations` endpoint sends StimaPulse-branded
operational notices directly to **info@rauell.systems** and
**royokola3@gmail.com**. These recipients are fixed server-side, not accepted
from request parameters. The shared email template embeds the current S logo.

Alerts cover scan-worker health, document failures, maintenance, job backlog,
expired leases, exhausted jobs, dispatcher failures and tariff-sync failures.
An unavailable database produces a safe database-health alert when Redis and
email remain reachable. Notices include suggested corrective actions and a link
to **Admin hub → Environment Health**. They exclude document contents, file
names, tenant information, passwords, tokens and raw provider errors.

Redis atomically leases each recipient's notification across serverless
instances. Send an initial incident, a changed incident after a five-minute
cooldown, a six-hour reminder while the incident persists, and one recovery
notice. A healthy first check sends nothing. Failed/uncertain deliveries retain
their event identity, content and Resend idempotency key for retry; the other
recipient is still attempted. Redis failures stop sending rather than falling
back to process memory. Keep this state database persistent (not an evicting
cache); losing it can cause repeat incident emails or missed recovery notices.
Resend's idempotency retention is finite: inspect provider records before
retrying a delivery that has remained uncertain for more than 24 hours.

## Configure cron-job.org

After deploying this change, create or update these jobs under your account:

| Job | URL | Schedule |
| --- | --- | --- |
| Recover/deliver background jobs | `https://stimapulse.com/api/cron/reconcile-jobs` | Every 30 minutes (`*/30 * * * *`) |
| Check health and notify admins | `https://stimapulse.com/api/cron/monitor-operations` | Every 3 hours, on the hour (`0 */3 * * *`) |
| Deliver support and plan notices | `https://stimapulse.com/api/cron/plan-notifications` | Every 3 hours, on the hour (`0 */3 * * *`) |

Run all hourly jobs on the same minute (:00) so one database wake-up serves them together. Each job checks Redis first (`src/lib/jobs/work-signal.ts`, `src/lib/billing/work-signal.ts`, and `src/lib/operations/status-cache.ts`) and aligns its periodic six-hour safety-net database check to `00:00`, `06:00`, `12:00`, and `18:00` UTC. When nothing is pending or dirty in between, they answer from Redis without touching Postgres so Neon can suspend; any schedule touching Postgres every five minutes or less would otherwise keep it awake all month. The monitor reports `dispatcher_offline` only after 65 minutes without a reconciliation heartbeat while jobs are queued.

Use GET (POST is also accepted for the monitor) and add the request header
`Authorization: Bearer <CRON_SECRET>`. Use the same secret configured as the Worker secret
`CRON_SECRET` in Cloudflare; never put it in the URL or repository. Set the monitor timeout to
120 seconds if the scheduler supports it. The endpoint declares
a 120-second maximum; confirm the deployment's actual function limit. A killed
request leaves its lease recoverable on the next check.

Required Production settings:

- `CRON_SECRET`: a long random secret, at least 16 characters.
- `APP_BASE_URL`: the actual production origin above (or your canonical domain).
- `RESEND_API_KEY` and a verified `EMAIL_FROM`.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: shared alert state.
- Valid database configuration. QStash execution additionally needs
  `BACKGROUND_JOBS_MODE=qstash`, `QSTASH_TOKEN` and both signing keys.
  Set `QSTASH_URL` to the API base URL shown in the QStash console, such as
  `https://qstash-us-east-1.upstash.io` (without `/v2`). Health checks and job
  publishers use this same endpoint. If omitted, the SDK global default is used.

Select **Test run** on the monitor job. Its response shows `status`, reason
codes and `notifications.sent/suppressed/failed`. An unhealthy incident with
successful notification returns HTTP 200: the monitoring task completed.
Delivery/storage failures return 503 and must remain visible in cron-job.org.
Run it twice: the second run should suppress duplicate notices. If the system
is healthy, zero emails is expected. Confirm actual delivery in both inboxes
and Resend's delivery logs; an accepted send alone does not prove inbox arrival.
Enable cron-job.org's own execution-failure notification as an independent
backstop. If both Redis and email fail, the application cannot email its own
failure. Visiting the health page or status endpoint never sends notices.

To verify delivery even while healthy, temporarily test the URL with
`?test=1`, using the same authorization header. Both admins receive a clearly
labelled **[Test]** email. Test state is separate from live incidents and repeat
tests are suppressed for six hours. Remove `?test=1` from the saved schedule.

## Resolve the screenshot's errors

**Scanner engine/definitions not reported:** older workers omit status fields.
This is now reported as missing health details, separately from genuinely stale
definitions. On the scanner PC, stop **StimaPulse Scan Worker**, pull the
updated code, then rerun `scripts/scan-worker/setup-windows.ps1` with your
production `-AppUrl` and installed `-ClamDirectory`. Use its secure token prompt
or existing protected token file; don't paste the token into chat. The setup
copies the current worker and creates a missing `freshclam.conf` with a database
mirror and database directory. Existing Freshclam configuration is preserved;
remove the template `Example` directive if present and verify its directory
matches clamd's `DatabaseDirectory`.

Run `freshclam.exe --config-file=<your freshclam.conf>` on that PC, inspect its
result, then start the scheduled worker task. The PC must be awake, online and
signed in for this pilot worker. Confirm that Environment Health shows an engine
version and a recent definition date. No server change can refresh the scanner
PC's definitions remotely. Uploaded files remain quarantined until clean scans.

**Waiting jobs:** the reconciliation job is necessary even when QStash is
configured. Check its one-minute schedule, the production URL, authorization
header and QStash delivery logs. Reconciliation now closes leftover delivery
intent for completed/cancelled/failed calculations and completed/failed studies,
and expires abandoned studies and old orphan jobs without interrupting active
worker leases. It doesn't generate replacement results or automatically rerun
exhausted jobs. Existing calculation recovery remains bounded to 15 minutes.

**Exhausted jobs:** inspect the original failure, fix it, then explicitly retry
the intended job through the protected admin API. This requires a verified
platform administrator with a recent sign-in and a same-origin request. A retry
makes publication due immediately and records an audit event. Publication IDs
remain monotonic so QStash does not suppress the retry as an old delivery. Failure history remains
visible; it is not erased to make the dashboard green.

No new schema migration is required by this operations change. Its parent
private-invitation change still requires migration 0033 when deploying both.
Local automated checks do not establish live worker recovery, scheduler setup,
provider availability or inbox delivery.
