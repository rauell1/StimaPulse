# Private account access and setup notifications

Keep `PUBLIC_REGISTRATIONS_ENABLED=false`. A recently signed-in, verified
platform administrator can send private invitations from **Admin hub →
Invitations and setup**, either to one email address or to confirmed waitlist
users. Ordinary email signup and social signup remain closed.

**Notify confirmed users** sends an account invitation to people without an
account and a workspace setup reminder to existing users without an active
organization. Users with an organization or a pending account erasure are
skipped. Unconfirmed waitlist entries receive no bulk notification. The message
explains how to name the organization and start **New assessment** for their
site and system. It does not create organizations, assign users to someone
else's organization or change access roles.

Administrative actions require a verified allowlisted platform administrator
and a recent sign-in. Request/completion audit records retain the actor and a
recipient digest, without passwords, tokens, or email message content. Account
erasure also removes access invitation and waitlist records, so erased accounts
are not included in a later setup notification run.

The dashboard includes direct invitations as well as waitlist entries, records
notification dates, and derives **Invited**, **Account created**, **Ready**,
**Expired**, **Revoked**, and pending-delivery states from persisted records and
the actual Auth account. An opened or consumed link alone never counts as an
account. **Revoke invitation** atomically invalidates an unused account link; it
does not delete an account or remove existing organization access.

The dashboard records notification dates. Repeating the bulk operation skips
previously delivered notifications; **Resend setup link** rotates a private
account link after a five-minute cooldown. Concurrent send attempts are leased
atomically. Resend REST calls carry an idempotency key. Provider failures are
reported, invalidate undelivered links, and leave the recipient retryable. Sends
have a 15-second network timeout per attempt. Idempotent invitations retry up to
three times on network failures, rate limits and temporary provider errors,
keeping the same payload and key and respecting short provider backoff. Other
emails are not automatically retried. If the provider confirms delivery but saving
the receipt fails, keep the private link valid and pending, and skip automatic
bulk re-delivery until an administrator checks the provider receipt.
If a request is interrupted during delivery, inspect the dashboard and provider
records before resending: delivery and database recording are separate systems.

Private links expire after seven days, are bound to the invited email and are
consumed atomically before signup. Only a token hash is stored. Row-level security without public policies keeps
invitation records inaccessible to direct authenticated/anonymous database
roles; the trusted server connection must own the table or have an approved
bypass role. The token is in
the URL fragment, so browsers do not send it in page URLs or referrers. Opening
a link does not consume it; email security scanners cannot create accounts.
Recipients choose their own passwords. The invite endpoint validates credentials,
same-origin JSON requests and rate limits before contacting Neon Auth. It keeps
provider email verification and session cookie behavior; it grants no admin role.
A failed or interrupted account creation requires a fresh invitation or sign-in
if the account already exists. Provider errors do not expose internal details.

## Deployment and one-time notification run

1. Apply `0033_private_access_invitations` to the target database and run the
   migration ledger/schema checks using the existing `.env.local` workflow.
2. Deploy the new invitation page and API route before sending any invitation.
3. Keep Neon Auth and `DATABASE_URL` on the same branch. Configure
   `NEON_AUTH_COOKIE_SECRET`, `RESEND_API_KEY`, verified `EMAIL_FROM`, and the
   actual reachable `APP_BASE_URL`. Neon Auth must permit its email signup API
   for the app's private invitation flow; the application continues blocking
   uninvited signup. Provider-level signup disabling cannot be bypassed by this
   application. Do not point users directly at the provider endpoint.
4. In the dashboard choose **Notify confirmed users**. Review its sent/skipped/
   failed summary and notification dates; retry failed deliveries after fixing
   email configuration. Check a new email in a controlled inbox, then complete
   signup, email verification if required, organization creation and one new
   assessment. No live delivery is verified by mocked tests.

For a larger waitlist, use the operator CLI to avoid the dashboard
serverless request duration limit. If a dashboard run is interrupted, review
notification dates before repeating it; completed recipients are skipped.

Optional operator CLI (PowerShell, repository root):

```powershell
# Preview eligibility only; does not send emails.
node --env-file=.env.local --conditions=react-server --import tsx scripts/notify-confirmed-access.ts
# Send after the page has deployed; already-notified users are skipped.
node --env-file=.env.local --conditions=react-server --import tsx scripts/notify-confirmed-access.ts --send
```

Live sending needs configured credentials. It is never triggered by builds,
migrations, CI, or visiting an admin page. Newly confirmed users can be included
by running the bulk action again. This is an access setup notification, not a
newsletter subscription or a marketing audience import.

## Validation

Tests cover recipient eligibility, email binding, expiry, single use, revoke/redemption races, concurrent
send deduplication, resend invalidation, signup origin/credential/rate-limit
checks, provider failure and preserved session cookies. PostgreSQL integration
tests run against a separate disposable database in the security integration
CI job; `ACCESS_INVITES_TEST_DATABASE_URL` must be an isolated localhost database.
