# Runbook: database incident

**Severity:** SEV1 for data loss or a full outage; SEV2 for errors in part of
the app.

## How you notice

- `/api/ready` fails and names the database.
- Pages return 500 with errors about a missing table or column (schema drift).
- A database-health alert email from the monitoring cron.
- Data looks wrong, or a customer reports missing records.

## Confirm

1. Check the [Neon status page](https://neonstatus.com/) and the Neon Console
   for the production project: compute state, connection errors, storage limits.
2. For suspected drift, run the read-only ledger check against production:

   ```bash
   DATABASE_URL_UNPOOLED=<production-direct-url> npm run db:check
   ```

   Exit 1 lists migrations the code expects but production does not have.
   Check that the target host it prints belongs to the production branch
   `br-noisy-surf-awwdoy3r` (see "Production database identity" in
   RECOVERY_AND_OPERATIONS.md); results from other branches do not apply.

## First response

- **Neon outage or compute suspended:** follow Neon's status updates; tell
  customers. Check plan limits (compute hours, storage) if the project was
  suspended.
- **Schema drift after a deployment:** roll the application back to the
  previous deployment first (the old code does not need the new schema), then
  apply the missing migrations properly.
- **Wrong or lost data:** stop any process that may be changing it (for
  example pause the relevant cron job), and do not try to repair rows by hand.

## Fix

- **Drift:** apply the pending migrations through the protected **Database
  release** workflow on `main`, after rehearsing them using
  [MIGRATION_REHEARSAL_CHECKLIST.md](../MIGRATION_REHEARSAL_CHECKLIST.md).
  Never use `drizzle-kit push`, never edit an applied migration.
- **Data loss or corruption:** follow RECOVERY_AND_OPERATIONS.md section 1.
  Create a branch from production at a timestamp before the problem, inspect
  it, and recover the specific data from the branch. Never restore over
  production without an explicit owner decision. Check the project's current
  history window first; it bounds how far back you can go.
- Remember that a database restore does not bring back deleted Blob files
  (RECOVERY_AND_OPERATIONS.md section 3).

## Verify recovery

- `npm run db:check` exits 0 against production.
- `/api/ready` passes; sign in and open projects and reports.
- For data recovery, confirm the restored records with the affected customer.

## Close

Record the recovery point achieved, the time taken and the cause. If personal
data was lost or exposed, also follow the
[security incident runbook](./security-incident.md).
