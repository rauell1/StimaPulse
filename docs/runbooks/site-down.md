# Runbook: site down or failing

**Severity:** SEV1 if the whole site is down; SEV2 if one area fails for many
customers.

## How you notice

- Customers report errors or blank pages.
- An external uptime monitor fails on `/api/health` or `/api/ready`.
- `/api/cron/monitor-operations` sends an alert, or cron-job.org reports
  failures for every job at once.

## Confirm

1. `curl -s https://stimapulse.com/api/health`
   - No response or a 5xx: the deployment or Vercel is failing.
   - It returns a `commit`: note it. Is it the commit you expect?
2. `curl -s https://stimapulse.com/api/ready`
   - Fails while `/api/health` works: configuration or database. Go to the
     [database runbook](./database-incident.md) if the database is named.
3. Check the [Vercel status page](https://www.vercel-status.com/) and the
   Vercel dashboard for the `stimapulse` project: latest production
   deployment, build state and runtime errors.
4. Check whether the problem started with the latest deployment.

## First response

- **A recent deployment caused it:** roll back now. In Vercel, use Instant
  Rollback to the last verified production deployment (RECOVERY_AND_OPERATIONS.md
  section 2). Never roll back to `b807515` or earlier, which predate the security
  fixes.
- **Vercel itself is degraded:** nothing to fix in the app. Post a status
  message to customers and follow the provider's updates.
- **Configuration error** (a missing or wrong environment variable): correct it
  in Vercel Production settings and redeploy the same commit. Do not change code
  during the incident.

## Fix

1. Read the runtime errors for the failing routes in Vercel.
2. If the cause is a schema mismatch (missing table or column), the database is
   behind the code: see the [database runbook](./database-incident.md). Never
   deploy code before its migration is applied.
3. Fix forward on a branch, verify with `npm run verify:launch`, and deploy
   through the normal `main` integration or the **Production redeploy**
   workflow.

## Verify recovery

- `/api/health` reports the intended commit; `/api/ready` passes.
- Sign in, open a workspace project, open a report, and confirm a quarantined
  download is still refused.
- The public pages (`/`, `/tools/solar-calculator`, `/articles`) load.

## Close

Record the bad and good commits, the time to recover and the cause. If you
rolled back, plan the fix-forward release.
