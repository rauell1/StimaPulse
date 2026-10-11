# Email branding and content

This is the living note for StimaPulse's outbound email. It exists so the
brand voice and content stay current: **when the brand, tone, or offering
changes, update this file and the templates it points to in the same change.**

## Where email lives in the code

| Concern | File |
| --- | --- |
| Branded HTML + text templates | `src/lib/email/templates.ts` |
| Content categories (labels, descriptions) | `src/lib/email/categories.ts` |
| Resend send client (REST, fail-soft in dev) | `src/lib/email/client.ts` |
| Signed link tokens (confirm / unsubscribe / delete) | `src/lib/email/tokens.ts` |
| Subscriber lifecycle + transactional sends | `src/features/newsletter/service.ts` |
| Subscribers table | `src/db/schema.ts` (`email_subscribers`) |

## Brand voice

- Plain-spoken and engineering-first. We help people make solar, storage, and
  EV-charging decisions across African markets; we do not hype.
- Useful and infrequent. Every send should earn its place in the inbox.
- Ink green (`#13241F`), forest green (`#275D4A`), lime (`#D9F95F`), and
  warm paper (`#F5F4ED`) match the website. Use the S pulse mark and the
  StimaPulse wordmark without a version badge. The tagline is "Energy decisions,
  made clear." The logo is a PNG attached inline using a MIME Content-ID, so mail clients
  do not need to fetch it from a website or protected deployment.
  `scripts/generate-brand-assets.mjs` generates its bundled bytes from the same
  canonical `public/logo-paper.svg` used for website icons. The shared Resend
  client includes that attachment for every branded template.

## Content categories

Defined once in `src/lib/email/categories.ts`:

- **Product updates** - new features and improvements.
- **Energy insights & tips** - practical guidance (the brand's expertise).
- **Newsletter roundup** - periodic digest.
- **Product announcements** - occasional, major only.

Renaming or adding a category is a brand-content change: update the enum, the
labels/descriptions, and this list together.

## The approval gate (important)

There are two classes of email, and they are treated very differently:

1. **Transactional** - a 1:1 response to the recipient's own action (subscription
   confirmation, welcome, unsubscribe, account-deletion link). These send
   automatically because the recipient just asked for them.
2. **Broadcast** - anything sent to more than one subscriber (a newsletter issue,
   an announcement). **Broadcasts must never send without explicit owner
   approval.** The existing privileged newsletter action sends only after an operator
   explicitly submits the content and audience. Rendering templates and running
   tests does not send messages. Newsletter recipients receive their existing
   personal unsubscribe URL and RFC 8058 one-click unsubscribe headers. Waitlist
   messages should remain limited to the early-access purpose promised at signup.

## Keep-up-to-date checklist

Review when the brand or product shifts (and at least twice a year):

- [ ] Wordmark, colors, and tagline in `templates.ts` match the current brand.
- [ ] Category set and descriptions still reflect what we actually send.
- [ ] `EMAIL_FROM` uses a verified Resend domain; SPF/DKIM/DMARC pass.
- [ ] Every non-transactional template has a working unsubscribe link and the
      `List-Unsubscribe` / `List-Unsubscribe-Post` headers.
- [ ] Confirmation and welcome copy still read true to the brand voice.
- [ ] The approval gate above still holds: no un-approved broadcast path exists.

## Configuration

Set in the environment (see `.env.example`):

- `RESEND_API_KEY` - Resend key. Without it, the email layer no-ops in
  development/preview and throws in production (so a real send is never dropped
  silently).
- `EMAIL_FROM` - one verified sender mailbox, e.g. `StimaPulse <hello@yourdomain>`.
  The client preserves this mailbox and always uses the StimaPulse display name.
- `APP_BASE_URL` - the actual public origin used for emails and public metadata,
  such as `https://energymonitoringdashboard.vercel.app`. Set this to your custom
  domain only after that domain is configured and reachable. Trailing slashes
  and paths are removed for brand assets. Without a configured origin,
  transactional templates use their destination origin; generic messages use
  Vercel's deployment host or the existing production address.
- `EMAIL_TOKEN_SECRET` - optional; signs email tokens. Falls back to
  `NEON_AUTH_COOKIE_SECRET`.

## Account deletion via email

Account deletion is a transactional email flow initiated only by the signed-in
user from `/workspace/account`. The signed link expires after one hour and opens
a public review page. No deletion occurs on GET; the user must explicitly submit
the permanent deletion form. The token is verified again at submission time.

The deletion primitive is direct SQL through the existing Neon HTTP database
role. On 2026-07-18, DELETE privileges were verified on the `vercel-dev`
`neon_auth.user`, `account`, `session`, `verification`, and `member` tables. App
data is removed in one batch before the Neon Auth rows are removed in a second
batch. Failure of the Auth batch is surfaced and is never reported as success.

The local `NEON_AUTH_BASE_URL` was not backed by the same branch as the local
`DATABASE_URL`, so session and admin API deletion could not be safely verified
on `vercel-dev` and are not used. Production must keep its Auth endpoint and
database connection branch-aligned.

## Roadmap

- **Account deletion via email** - done. Signed one-hour link, explicit
  confirmation, app-data erasure, Neon Auth erasure, and sign-out.
- **Approval-gated broadcasts** - campaign drafting (optionally AI-assisted) with
  a mandatory human approve-before-send step. See the approval gate above.

## Consistent communication outputs

Subscription confirmations, welcomes, waitlist messages, access invitations,
account-deletion confirmations, quotation reminders and admin announcements all
use `templates.ts`. HTML and plain-text versions include the same destination
and privacy links. Admin-written announcement content is escaped as plain text;
its paragraphs and line breaks are retained. Signed URLs are unchanged except
for HTML attribute escaping, so confirmation and unsubscribe tokens still work.

The shared sender is StimaPulse. A quotation reminder describes the buyer as
the issuer; it does not imply StimaPulse is the equipment vendor. Client proposals
and engineering exports continue using the parent organisation's identity.

## Neon Auth emails require provider configuration

Password-reset messages and verification codes are generated by **Neon Auth**,
not by the application's Resend templates. Updating the repository does not
change those provider-managed messages. In the Neon Auth project's email/SMTP
settings, configure the StimaPulse sender display name and verified mailbox,
application name, and actual production application URL. If the provider offers
custom templates, use the S-logo PNG from that origin, the palette above, and
clear reset/verification instructions while retaining the provider's required
link and code placeholders. Never replace token URLs with a generic sign-in URL.

Keep production and preview redirect origins separate and configure allowed
redirect URLs for `/auth/reset-password` and `/auth/verify-email` as required by
the provider. Verify a real reset and verification email in a controlled inbox
after configuration. No provider changes or live sends are performed by the
local branding checks; those checks validate generated outputs only.

## Email logo verification

Run `npx vitest run src/lib/email/templates.test.ts src/lib/email/client.test.ts`
to verify all shared templates use the inline logo and the Resend request carries
the matching PNG Content-ID. These checks mock delivery and send no email. After
deployment, confirm the logo in a new confirmation email in Gmail and Outlook.
Previously delivered messages retain their original remote image URL; this
change applies to new sends. Email clients may still hide images by user policy,
so the StimaPulse wordmark remains readable text and the icon has short alt text.

## Strict platform branding, including authentication

Every platform email must identify **StimaPulse** in its sender, subject and body
and use the current S pulse mark. Customer organization branding belongs in their
client deliverables, not platform verification, password reset or service messages.
The shared sender enforces the StimaPulse display name and branded subject. The
canonical website icon and embedded email PNG are checked for byte equality by
`src/lib/email/client.test.ts`.

Neon Auth's default mail bypasses the application sender. Changing `EMAIL_FROM`
in Vercel alone cannot change those messages. Neon currently supports custom
email delivery through signed webhooks, documented at:

- https://neon.com/docs/auth/guides/customize-emails
- https://neon.com/docs/auth/guides/webhooks

### Production setup

1. Merge and deploy the StimaPulse authentication webhook code first. The route
   is `/api/webhooks/neon-auth`, accepts POST only and must be publicly reachable
   over HTTPS without Vercel deployment-protection challenges or redirects.
2. In Vercel Production, verify `NEON_AUTH_BASE_URL` refers to the intended Neon
   Auth branch; configure `RESEND_API_KEY`, `EMAIL_FROM` on a verified sending
   domain, and `APP_BASE_URL` for the public application. Redeploy changes.
3. In that Neon branch's **Auth → Configuration**, set **Application Name** to
   `StimaPulse`. This fixes the fallback project-name text but does not by itself
   replace the Neon sender or template.
4. In **Auth → Configuration → Webhooks**, configure:
   `https://energymonitoringdashboard.vercel.app/api/webhooks/neon-auth`.
   Subscribe to **send.otp** and **send.magic_link**, enable delivery and set
   timeout to **10 seconds**. These subscriptions replace Neon's default email
   delivery; do not enable them before the deployed handler is ready.
5. Request verification for a mailbox you control, verify that its code works,
   and test password recovery. Confirm sender display name, subject, body and S
   logo all show StimaPulse, with no Neon/project-name branding. Images may still
   be hidden by a user's email-client policy; the wordmark remains readable text.
6. Check Neon webhook delivery and Resend logs. A failure must not be reported as
   successful delivery. Previously received messages cannot be changed.

The webhook validates Ed25519 detached JWS signatures using only the configured
Neon Auth branch's JWKS. It binds the raw body and timestamp, rejects stale/future
or mismatched events, caps payload size and validates link origins. Codes/tokens
are not logged. Auth emails use a single five-second provider attempt so Neon's
blocking flow can retry within its 15-second global deadline. Event UUIDs provide
stable Resend idempotency across concurrent/retried webhook deliveries. Expired
credentials are acknowledged without sending. No separate webhook secret,
database migration or cron job is needed.

Until Neon webhook subscriptions are enabled, the default Neon-branded messages
will continue. This setup requires a Neon account operator; application CI cannot
prove that provider setting or live email delivery has been configured.
