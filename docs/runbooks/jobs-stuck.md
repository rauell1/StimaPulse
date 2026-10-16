# Runbook: calculations or background jobs stuck

**Severity:** SEV2 when calculations fail for many customers; SEV3 for single
runs.

## How you notice

- Customers see calculations waiting to start, or failing with a retry message.
- Alert emails or `/api/operations/status` report `dispatcher_failed`,
  `dispatcher_offline`, `expired_job_leases`, `exhausted_jobs`,
  `interrupted_analyses` or `recent_failed_analyses`.

## Confirm

```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" https://stimapulse.com/api/operations/status
```

Note the `reasons`. Then check the Admin hub Environment Health page and the
Vercel runtime logs for `jobs.dispatch_failed` and
`authoritative run recovery failed` events.

## First response

- Check that cron-job.org is still calling `/api/cron/reconcile-jobs` **every
  minute** with the bearer `CRON_SECRET`. A stopped reconcile job is the most
  common cause of stuck work. See the [scheduled jobs runbook](./scheduled-jobs.md).
- Do not ask customers to keep resubmitting; repeated requests use quota and do
  not fix the cause.

## Fix

Follow RECOVERY_AND_OPERATIONS.md section 4 ("Calculations stuck waiting to
start"). In short:

1. For QStash mode, confirm in Vercel Production: `BACKGROUND_JOBS_MODE=qstash`,
   the production `APP_BASE_URL`, `QSTASH_TOKEN`, both signing keys and
   `QSTASH_URL` (the API base without `/v2`).
2. Check the QStash console for delivery failures to the worker endpoint
   (wrong URL, signature failures, timeouts).
3. Check the [Upstash status page](https://status.upstash.com/) for QStash or
   Redis incidents.
4. Runs without a live lease are failed automatically after the 15-minute
   deadline, with a retry message; completed reports and saved inputs are kept.
   Once the cause is fixed, customers can start a new calculation.
5. For `exhausted_jobs`, read the failure reason in the logs before an
   administrator retries; a repeated failure usually means bad input or a code
   fault, not a transient problem.

## Verify recovery

- `/api/operations/status` no longer lists job reasons.
- Run a calculation on a test project and confirm it completes and produces a
  report.

## Close

Record the cause and how long work was delayed. If a configuration value was
wrong, note where it is documented so it is checked on future releases.
