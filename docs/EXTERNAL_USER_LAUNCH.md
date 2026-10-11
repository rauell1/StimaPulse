# External user launch workflows

Updated 11 October 2026. Code completion is separate from production acceptance.

## Customer journey

1. A platform administrator sends a private account invitation from the waitlist or
   access dashboard. Public registration can stay closed.
2. The customer creates and verifies their account, then creates a workspace.
3. Home shows a checklist until a saved calculation succeeds: create a project,
   enter assessment inputs, calculate and review results. The existing Free/Pro
   allowance and request-upgrade workflow remain available under Plan and usage.
4. Workspace owners and administrators can invite existing verified accounts under
   Your team. Links expire after seven days and work once, only for the verified
   recipient email. Resend atomically replaces the previous link; a rejected replacement preserves it.
   Revoke prevents acceptance. Only owners can resend/revoke administrator invitations.
   New accounts still require a private invitation from a platform administrator;
   request one through Support. There is no public-registration bypass.
5. Owners can manage owners/admins; admins can manage members/viewers. Self-demotion
   is refused, and organization locking preserves an owner during concurrent changes.
   Role changes take effect on the next server request. The shared workspace limit
   is 100 members; invite attempts are limited to 50 per manager per UTC day.
6. Support records a reference, subject, details and optional error reference.
   Customers see their own request history/status; platform admins see requests in
   Customer Support. Five submissions per person per UTC day are allowed. Requests
   and acknowledgement/admin emails commit together. Both configured operational
   recipients (info@rauell.systems and royokola3@gmail.com) are notified. Full ticket
   details stay in the dashboard rather than email. Account erasure removes tickets,
   associated unsent/history notifications and team invitations associated with that
   account; workspace deletion cascades these records.
7. Owners/admins can download PDF payment acknowledgements under Plan and usage.
   These show the recorded external payment, reference and coverage, using the
   StimaPulse name and canonical S logo. They are not tax invoices. Legal invoice
   details, prices, cancellation and refund terms still need the operator's decisions.

## Migration and scheduled notifications

Apply additive migration `0035_customer_launch_workflows` through the protected
**Database release** workflow on main, or the documented `npm run db:release` with
an owner connection. It adds two RLS-protected tables and extends the existing email
outbox constraint. Old migrations are unchanged. Before this migration, new team and
support pages show setup-in-progress; the existing notification cron continues working.
Never change historical ledger hashes to bypass verification.

The existing `/api/cron/plan-notifications` schedule (once per minute, exact bearer
CRON_SECRET) now queues a renewal notice seven days before expiry and an expiry
notice afterward. Notices go to verified owners/admins, excluding configured permanent
administrator entitlements. Stable events prevent duplicates across overlapping jobs;
changed plans/expiry cancel obsolete queued notices. Each invocation adds at most 100
notices and sends at most two, using the existing finite retries and delivery leases.
No payment is collected automatically. Review failed notifications in Plan Requests &
Payments and verify real inbox receipt after rollout.

## Scanner hosting independent of a personal PC

An always-on Linux host with Docker Compose can run the existing scanner:

```sh
docker compose -f scripts/scan-worker/docker/compose.yml up -d --build
```

Set STIMAPULSE_SCAN_URL to the production HTTPS origin and MALWARE_SCAN_WORKER_TOKEN
privately on that host, matching the application secret. Do not commit a populated env
file. The worker shares ClamAV's network namespace, keeping its loopback protocol
unchanged. No unauthenticated ClamAV port is published. Definitions persist in a named
volume; the worker runs without root/capabilities with a read-only filesystem, and both
services have health checks and restart policies. Allocate at least 3 GB RAM for ClamAV,
update images regularly, and supervise unhealthy container states externally: Docker's
restart policy alone does not restart an unhealthy running process. Monitor application
heartbeats and definitions; test clean, infected and failed-engine quarantine paths
before retiring the Windows task. This configuration has not been hosted in production.

## Disposable Blob restoration drill

With a private Blob token provided by the operator:

```sh
node scripts/blob-backup/restore-drill.mjs --confirm-disposable-only
```

The drill creates one random probe under recovery-drills/, backs up only that prefix,
verifies the backup, deletes only the probe, restores it and checks the exact bytes.
It cleans up its probe/local temporary directory and exits nonzero on failure. No
customer keys are selected. Record the timestamp, elapsed time and result without the
token. This tests the configured storage path, not the recovery of all customer data.
Continue regular backups with the existing backup tool, retaining encrypted copies off
host and pruning erased data. Perform a fresh disposable Neon point-in-time drill and
preview application rollback using RECOVERY_AND_OPERATIONS.md; measure actual RPO/RTO.

## Required operator acceptance before broad paid launch

- Verify the full private invite, email verification, assessment/calculation, upgrade,
  payment acknowledgement, renewal and support journey on the production deployment.
- Enable provider-backed admin MFA when supported, or an approved identity/access layer.
  Existing verified allowlisting and recent sign-in checks are not MFA. Neon Auth SDK
  currently exposes no supported two-factor setup for this application.
- Confirm the selected AI model works with production credentials and configured
  token pricing/budgets; approve provider commercial/customer-data terms. Configured
  environment variables alone do not prove provider access or data-use permission.
- Host and observe the scanner continuously, verify actual admin alert delivery, and
  witness the real Blob/Neon/rollback drills. Local tests cannot establish these.
- Publish approved prices, refund/cancellation rules and support response expectations.
  Do not advertise legal/tax certification or recovery guarantees from these changes.
