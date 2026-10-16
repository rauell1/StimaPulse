# Incident runbooks

Short, step-by-step responses for the incidents most likely to affect
StimaPulse in production. Each runbook says how you notice the problem, how to
confirm it, what to do first, how to fix it and how to close it. They point to
the detailed procedures that already exist rather than repeating them:

- [RECOVERY_AND_OPERATIONS.md](../RECOVERY_AND_OPERATIONS.md): database
  point-in-time recovery, application rollback, Blob backup and restore, stuck
  calculations.
- [OPERATIONS_EMAIL_ALERTS.md](../OPERATIONS_EMAIL_ALERTS.md): the monitoring
  cron, alert emails and their configuration.
- [MIGRATIONS.md](../MIGRATIONS.md) and
  [MIGRATION_REHEARSAL_CHECKLIST.md](../MIGRATION_REHEARSAL_CHECKLIST.md):
  schema changes and drift.
- [MALWARE_SCAN_WORKER.md](../MALWARE_SCAN_WORKER.md): the upload scanner.
- [EMAIL_BRANDING.md](../EMAIL_BRANDING.md): email sending and the Neon Auth
  webhook.

## Runbooks

| Runbook | Use it when |
| --- | --- |
| [Site down or failing](./site-down.md) | Pages error or time out, `/api/health` or `/api/ready` fails, or a deployment broke production |
| [Database incident](./database-incident.md) | `/api/ready` reports the database, pages 500 on missing tables or columns, or data looks wrong or lost |
| [Calculations or background jobs stuck](./jobs-stuck.md) | Calculations stay queued, alerts mention the job dispatcher, expired leases or exhausted jobs |
| [Upload scanner unhealthy](./scanner-unhealthy.md) | Uploads stay quarantined, or alerts mention the scanner, overdue scans or stale definitions |
| [Email not arriving](./email-delivery.md) | Sign-in, verification, invitation or notification emails are missing or unbranded |
| [Scheduled jobs failing](./scheduled-jobs.md) | cron-job.org reports failures, or maintenance or tariff scan alerts appear |
| [Security incident or data breach](./security-incident.md) | Suspected unauthorized access, leaked credentials or exposure of personal data |

## Severity

| Level | Meaning | Response |
| --- | --- | --- |
| SEV1 | Site down for everyone, data loss, or a confirmed security breach | Start now, any hour. Communicate within 30 minutes. |
| SEV2 | A major feature is broken for many customers (sign-in, calculations, uploads) | Start within one hour during the day. |
| SEV3 | Degraded or affecting a few customers, with a workaround | Next working day. |

## Roles

Fill these in before launch and keep them current.

| Role | Person | Backup |
| --- | --- | --- |
| Incident lead (decides, communicates) | | |
| Technical responder (Vercel, Neon, Upstash, Resend access) | | |
| Data protection contact (privacy@stimapulse.com) | | |

Operational alerts are emailed to info@rauell.systems and royokola3@gmail.com by
`/api/cron/monitor-operations` (see OPERATIONS_EMAIL_ALERTS.md).

## Rules for every incident

1. **Write down the time** you noticed and what you saw. Keep a running log in
   the incident ticket: actions, times, results.
2. **Never paste secrets** (database URLs, `CRON_SECRET`, API keys, tokens) into
   tickets, chat, email or screenshots.
3. **Do not restore over production** or run destructive SQL during an incident.
   Restore to a branch first, as RECOVERY_AND_OPERATIONS.md describes.
4. **Prefer rollback over hot fixes.** Roll the application back to the last
   verified deployment, then fix forward calmly.
5. **Tell customers early** for SEV1 and SEV2, even if the cause is unknown.
6. **Close properly:** confirm recovery with the checks in the runbook, then
   write a short review (what happened, impact, cause, what changes).

## Quick checks

```bash
# Process alive and which commit is deployed
curl -s https://stimapulse.com/api/health

# Configuration and database readiness
curl -s https://stimapulse.com/api/ready

# Operational status with reason codes (keep the secret out of shell history)
curl -s -H "Authorization: Bearer $CRON_SECRET" https://stimapulse.com/api/operations/status
```

The **Admin hub → Environment Health** page shows the same scanner,
maintenance and job state for signed-in platform administrators.
