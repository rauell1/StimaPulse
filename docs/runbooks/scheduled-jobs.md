# Runbook: scheduled jobs failing

**Severity:** SEV2 if `reconcile-jobs` or `monitor-operations` stop (work stalls
and alerts go silent); SEV3 for the daily and tariff jobs.

The scheduled jobs run from cron-job.org, not Vercel Cron. Each one calls a
protected endpoint with the header `Authorization: Bearer <CRON_SECRET>`.

| Endpoint | Schedule | What it does |
| --- | --- | --- |
| `/api/cron/reconcile-jobs` | Every minute | Recovers and delivers background work |
| `/api/cron/monitor-operations` | Every five minutes | Checks health and emails admins |
| `/api/cron/plan-notifications` | Every minute | Queues and sends plan renewal and expiry notices |
| `/api/cron/daily-maintenance` | Daily, 02:00 UTC | Maintenance tasks; records a heartbeat |
| `/api/cron/scan-kplc-tariffs` | 06:00 on the 1st and 16th | Checks for KPLC tariff changes |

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
   - **401 or 403:** the bearer secret does not match `CRON_SECRET` in Vercel
     Production.
   - **404:** wrong URL or domain.
   - **5xx or timeout:** the endpoint ran and failed; check Vercel logs.
2. Use the job's **Test run** to see the response directly.

## Fix

- **Secret mismatch:** update the job's header to the current `CRON_SECRET`. If
  the secret was rotated in Vercel, every job needs the new value.
- **Wrong URL:** use the canonical production origin, `https://stimapulse.com`.
- **Endpoint failing:** read the Vercel runtime logs for that route, fix the
  underlying cause (database, Redis, email), and test again.
- **Monitor returns 503:** alert delivery or alert storage failed; see the
  [email runbook](./email-delivery.md).

## Verify recovery

- Each job's latest executions succeed in cron-job.org.
- `/api/operations/status` no longer lists maintenance or tariff scan reasons.

## Close

Record which jobs were affected and for how long, and any work that needs
catching up (for example a missed tariff scan; see KPLC_TARIFF_SCANS.md).
