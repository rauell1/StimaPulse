# Email branding and content

This is the living note for SafariCharge's outbound email. It exists so the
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
- Deep-green (`#172a22`) with a lime accent (`#8aa915`); the wordmark is
  "SafariCharge" with a small "V2" tag. Keep these in sync with the app.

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
   approval.** As of this note there is deliberately no code path that broadcasts
   to the list. When the broadcast/campaign feature is built, it must require an
   approve-before-send step; drafting may be AI-assisted, but approval is human.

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
- `EMAIL_FROM` - verified sender, e.g. `SafariCharge <hello@yourdomain>`.
- `APP_BASE_URL` - origin used to build links in emails.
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
