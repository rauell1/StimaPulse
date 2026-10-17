# Runbook: email not arriving

**Severity:** SEV2 when sign-in or verification emails fail (customers cannot
get in); SEV3 for notifications.

## How you notice

- Customers do not receive verification, password reset or invitation emails.
- Emails arrive with provider branding instead of StimaPulse branding.
- Operational alert emails stop, or arrive late.

## Confirm

1. Check the Resend dashboard for the affected messages: accepted, delivered,
   bounced, or rejected. An accepted send alone does not prove inbox arrival.
2. Check the [Resend status page](https://resend-status.com/).
3. For authentication emails, check the Neon Auth webhook configuration and the
   Vercel logs for `/api/webhooks/neon-auth`.
4. Ask the customer to check spam and any corporate mail filtering.

## First response

- **Resend outage:** wait for recovery; tell affected customers.
- **Domain or sender problem:** confirm `EMAIL_FROM` is a verified sender and
  the domain's SPF, DKIM and DMARC records are still valid.
- **Unbranded authentication emails:** Neon Auth is sending its own emails
  instead of calling the StimaPulse webhook. Platform emails must use StimaPulse
  branding and the canonical S logo. Re-check the webhook setup below.

## Fix

- Re-check the Neon Auth webhook following
  [EMAIL_BRANDING.md](../EMAIL_BRANDING.md): `/api/webhooks/neon-auth` deployed
  and publicly reachable, the webhook configured in **Auth → Configuration →
  Webhooks**, and its signing details matching the application.
- Confirm `RESEND_API_KEY` in Vercel Production is valid and not a restricted
  key without send permission (a `restricted_api_key` reason in alerts).
- For operational alerts, also confirm Upstash Redis is reachable; alert state
  lives there and Redis failures stop sending rather than duplicate emails.

## Verify recovery

- Trigger a password reset for a test account and confirm a branded email
  arrives.
- Run the monitoring cron with `?test=1` (see OPERATIONS_EMAIL_ALERTS.md) and
  confirm both admin inboxes receive the test notice, then remove `?test=1`.

## Close

Record which emails were affected and for how long. Consider whether affected
customers need a direct message.
