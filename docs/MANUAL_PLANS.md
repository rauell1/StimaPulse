# Organization plans and external payments

Every organization shares a plan across its members. Membership roles still
control who may edit projects, manage the organization or view reports. A plan
never grants a member administrative rights. This release does not charge a
card or initiate M-Pesa payments.

## Starting allowances

| Plan | Server calculations per calendar month | Daily safeguard | Professional Word/PDF downloads | Advanced tools |
| --- | ---: | ---: | --- | --- |
| Free | 3 | 3 | Upgrade required | Upgrade required |
| Pro | 1,000 | 200 | Included for permitted roles | Included for permitted roles |

Advanced tools include custom tariffs, optimization, procurement, fleet and
financial management, and monitoring setup. Optimization has a separate daily
limit of 100 for Pro. Existing saved readings remain
readable. The underlying energy calculations and accuracy do not vary by plan.

All plans retain planning previews, saved projects, web reports and data
exports. Saving an assessment's planning preview is distinct from requesting a
server calculation; previews do not consume the server calculation allowance.
This release does not impose project-count or membership-count limits.

Submitted server calculations consume both monthly and daily reservations,
including failed or cancelled jobs. Failed database saves roll back their
reservations. Opening a saved result, including the reuse of an identical
completed server calculation, does not consume another reservation. Deleting
results does not refund usage. Limits and usage persist in PostgreSQL and are
enforced atomically across serverless instances. Upgrades and renewals increase
the available allowance without resetting consumed usage; expiry does not
reset usage either. Counters reset at UTC month/day boundaries (3:00 AM Nairobi).
Adjust the starting limits centrally in `src/lib/billing/plans.ts`.

## Customer workflow

1. Open **Organization > Plan and usage** to see the current plan, allowance and
   renewal date. An owner or administrator selects **Request this plan** or
   **Request renewal**.
2. The dashboard saves one pending request per organization and queues a
   transactional email to both **info@rauell.systems** and
   **royokola3@gmail.com**. An existing pending request prevents duplicates.
3. Arrange price and payment externally. Requesting a plan never activates paid
   features or records a payment. Customers can cancel a pending request.
4. The platform administrator reviews the request in **Admin hub > Plan Requests
   & Payments**. After verifying the payment, record its provider/reference,
   amount, currency and expiry, and tick the payment confirmation checkbox.
5. **Confirm payment and activate** atomically records the payment, approves the
   matching pending request, changes the plan, writes an audit event and queues
   a confirmation to verified organization owners/admins and the requester.

You can record a payment or renewal directly from **Organization Management**
when no request exists. Choosing Free requires no payment record. Paid changes
require an explicit confirmation, positive amount, unique reference and future
expiry. Use a provider prefix in references, e.g. `M-PESA:TRANSACTION123`, to
distinguish transaction systems. Currency amounts use the same exact parser as
project money fields, including whole-unit currencies such as UGX.
Renewing the same active paid plan must extend its existing expiry; an unchanged
or shorter period cannot record another renewal payment or approve its request.

Only a verified platform administrator with a sign-in within the previous 30
minutes can activate plans, decline requests or retry emails. The actions use
the server session and organization membership, not posted requester identities.
Requests are limited to three per organization per UTC day, even if cancelled.
Payment references are globally unique. Concurrent approval/decline and repeated
payment submissions cannot commit conflicting decisions or duplicate receipts.

## Expiry and existing accounts

Paid access lasts through the selected expiry date in Nairobi and expires at
the following local midnight. Authorization, calculation allowances and
professional downloads derive the effective plan on every request. An expired
plan behaves as Free without a cron dependency or deletion of project data.
The recorded paid plan and expiry remain available for history and renewal.
The admin badge says **Workspace active** for an unsuspended organization;
subscription expiry is displayed separately.

Migration `0034_manual_plan_upgrades` normalizes legacy `premium` rows to Pro
and initializes current-month usage from existing authoritative runs, so the
release does not grant a fresh allowance to previously active workspaces.
Existing paid rows with no expiry retain access for compatibility and show a
renewal-date warning. Review them and record a confirmed payment and expiry;
all new paid activations require one. Unknown tier names fail closed to Free.

## Deployment and email delivery

Deploy the migration with the other migrations in the branch:

```powershell
node --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate
node --env-file=.env.local --import tsx scripts/check-migrations.ts
node --env-file=.env.local --import tsx scripts/check-schema-drift.ts
```

Set `RESEND_API_KEY`, a verified `EMAIL_FROM`, `APP_BASE_URL` and `CRON_SECRET`
in the deployment environment. The database connection must point to the same
Neon branch as Neon Auth; notification recipients are verified against
`neon_auth.user`. All existing authentication and migration prerequisites still
apply. Deploy code only after its migration succeeds.
The default platform-admin allowlist includes both recipient addresses. If
`ADMIN_EMAILS` is overridden, include both addresses to retain their dashboard
access; receiving an email alone does not grant administrative permissions.

In cron-job.org, schedule a GET or POST every minute to:

```text
https://energymonitoringdashboard.vercel.app/api/cron/plan-notifications
```

Set the request header `Authorization: Bearer <CRON_SECRET>` securely. Enable
cron-job.org failure alerts. Do not put the secret in the URL. HTTP 200 means the
batch completed; 503 means delivery/configuration or manual-retry attention is
needed. Requests are capped at two parallel deliveries per invocation. After a
dashboard action, Next.js also attempts delivery after returning the response;
the recurring schedule provides recovery if that attempt is interrupted.

Each event/recipient has a durable PostgreSQL queue record, an atomic three-minute
lease and a stable Resend idempotency key. Failed delivery retries every five
minutes, up to five attempts. Automatic retries stop after 23 hours to stay
inside Resend's finite 24-hour deduplication window. Sent records do not resend.
This is durable, at-least-once delivery, not an exactly-once email guarantee.

**Plan Requests & Payments** shows outstanding messages and a guarded manual
retry. First check Resend delivery logs: a send may have succeeded before its
database receipt was saved. Retrying a failed notice after the deduplication
window creates a new delivery ID and may send a duplicate. The health dashboard
flags failed messages and messages waiting more than ten minutes.

Notifications use the shared StimaPulse email layout and embedded PNG logo.
Tenant members cannot read notification queue contents or write billing rows
through authenticated database access. Account erasure removes the person's
requests and email records; deleting an organization cascades its billing data.
Confirmed payment records remain attributable to the organization while it
exists, and can be reviewed from the administrator payment history.

## Verification

Local PostgreSQL integration tests cover atomic request/payment storage,
duplicate references, concurrent request/decision/delivery races and monthly
quota reservations. Unit tests cover Pro and legacy paid access, exact expiry,
role/tenant isolation, payment validation, safe branded emails and cron access.

For a controlled live check, use an isolated organization and a mailbox you
control: submit a request, check both admin deliveries and dashboard visibility,
record a real or explicitly designated test payment, verify access and receipt,
then set the organization back to Free. Check that saved results remain visible
and protected downloads/advanced writes are blocked. Do not use invented payment
records in a real customer's organization. Code tests do not prove live email
delivery, production auth/database alignment or cron-job.org scheduling.

## Permanent platform administrator access

Accounts explicitly configured in private server settings receive permanent
Pro features and Pro calculation allowances in their existing
workspaces. No account identifiers or privileged email defaults are embedded in
the entitlement logic. No payment reference, receipt or expiry is required
for this account entitlement. The server verifies the identity and email status;
client-supplied email addresses cannot grant access.

Organization subscriptions remain separate. Other members retain their workspace's
purchased plan, and administrator access does not grant membership, override viewer
permissions, restore suspended workspaces or erase usage. Plan and usage shows
permanent Pro access and hides unnecessary upgrade/renewal requests. The
organization administration table shows both the subscription and the signed-in
administrator's access. Pro's normal daily/monthly limits still apply.

Configure both of these private Vercel Production environment variables:

- `ADMIN_EMAILS`: the approved administrator email addresses, separated by commas.
- `ADMIN_ENTERPRISE_USER_IDS`: the corresponding existing Neon Auth user UUIDs,
  separated by commas. Obtain these from the trusted Neon Auth administration
  interface or a read-only query of `neon_auth."user"`; do not accept customer IDs
  from a signup form or profile field as entitlement configuration.

For the requested setup, configure the existing verified accounts for
`royokola3@gmail.com` and `info@rauell.systems`. Each account must match both lists
and have verified email. Missing or malformed ID configuration grants no override.
Do not prefix either setting with `NEXT_PUBLIC_`. Redeploy after changing settings.
Removing an ID revokes the override after deployment while retaining normal paid
organization access. A deleted and recreated account gets a different UUID and
must be explicitly reapproved by the operator.

## Two-tier compatibility

Only Free and Pro can be requested or activated. Existing Enterprise and premium
organization values resolve to Pro with their original expiry; historical receipts
remain unchanged. Pending Enterprise requests can be fulfilled as Pro, and queued
legacy notifications use the Pro name. No database migration is required.

The private `ADMIN_ENTERPRISE_USER_IDS` variable retains its existing name for
compatibility and grants permanent Pro access when both the verified user ID and
configured admin email match. No environment changes are required for this rename.
