# Runbook: scheduled jobs failing

**Severity:** SEV2 if `reconcile-jobs` or `monitor-operations` stop (work stalls
and alerts go silent); SEV3 for the daily and tariff jobs.

The scheduled jobs run from cron-job.org. Each one calls a
protected endpoint with the header `Authorization: Bearer <CRON_SECRET>`.

| Endpoint | Schedule | What it does |
| --- | --- | --- |
| `/api/cron/reconcile-jobs` | Every 30 minutes (`*/30 * * * *`) | Recovers and delivers background work; skips the database when no work is pending |
| `/api/cron/monitor-operations` | Every hour (`0 * * * *`) | Checks health and emails admins |
| `/api/cron/plan-notifications` | Every hour (`0 * * * *`) | Queues and sends plan renewal and expiry notices |
| `/api/cron/daily-maintenance` | Daily, 02:00 UTC | Maintenance tasks; records a heartbeat |
| `/api/cron/scan-kplc-tariffs` | 06:00 on the 1st and 16th | Checks for KPLC tariff changes |

Keep the frequent jobs on the same minute (:00) so one database wake-up serves
them all. Neon suspends the database after five idle minutes; any job that runs
every five minutes or more often keeps it awake all month and exhausts the free
compute allowance.

## How you notice

- cron-job.org execution-failure emails (enable these as an independent
  backstop).
- Alerts with `maintenance_failed`, `maintenance_overdue`,
  `kplc_tariff_scan_failed` or `kplc_tariff_scan_overdue`.
- Silence: no alerts at all during a known problem can mean the monitor itself
  stopped.

## Confirm

1. In cron-job.org, open each job's execution history: status codes and
   response bodies.
   - **401 or 403:** the bearer secret does not match the `CRON_SECRET` Worker
     secret in Cloudflare.
   - **404:** wrong URL or domain.
   - **5xx or timeout:** the endpoint ran and failed; check the Worker logs in Cloudflare (Workers > stimapulse > Observability).
2. Use the job's **Test run** to see the response directly.

## Fix

- **Secret mismatch:** update the job's header to the current `CRON_SECRET`. If
  the secret was rotated in Cloudflare, every job needs the new value.
- **Wrong URL:** use the canonical production origin, `https://stimapulse.com`.
- **Endpoint failing:** read the Worker logs for that route (Cloudflare: Workers > stimapulse > Observability), fix the
  underlying cause (database, Redis, email), and test again.
- **Monitor returns 503:** alert delivery or alert storage failed; see the
  [email runbook](./email-delivery.md).

## Verify recovery

- Each job's latest executions succeed in cron-job.org.
- `/api/operations/status` no longer lists maintenance or tariff scan reasons.

## Close

Record which jobs were affected and for how long, and any work that needs
catching up (for example a missed tariff scan; see KPLC_TARIFF_SCANS.md).
