# Proposal videos MVP

Status: decisions confirmed on 21 October 2026. The video template is built
(`services/video-templates/proposal-v1/`) with sample renders in
[visuals/proposal-video](visuals/proposal-video/); the render pipeline and
workspace button are not built yet.

Turn every saved StimaPulse assessment into a short, StimaPulse-branded video
that shows the customer's system, cost, savings and payback, ready to send on
WhatsApp or by email. Videos are rendered with
[HyperFrames](https://github.com/heygen-com/hyperframes), the framework already
used for the [promo video](VISUAL_GUIDE.md#promo-video).

## Confirmed decisions

| Question | Decision |
|---|---|
| Whose branding does the video carry? | **StimaPulse.** Canonical S pulse logo and StimaPulse tokens. The customer's name and the sender's contact details appear as content, not branding. |
| Is HyperFrames Cloud acceptable for the pilot? | **Yes.** Our own AWS Lambda stack is a later option, not a pilot requirement. |
| Which formats? | **Both:** vertical 9:16 (WhatsApp, phone) and landscape 16:9 (email, meetings). |
| Is a pilot organization available? | **Yes.** One installer organization is ready. |

> **Branding rule note.** `AGENTS.md` says customer proposals and reports keep
> the customer organization's branding. Proposal videos are a deliberate
> exception decided by the product owner, now recorded in `AGENTS.md`. Word and
> PDF proposals are unchanged.

## Why

- Installers send Word and PDF proposals that customers rarely read on a phone.
- In Kenya and East Africa, solar sales happen on WhatsApp. A 45-second video
  is watched and forwarded to the other people who approve the spend; a
  10-page PDF is not.
- The deciding numbers (upfront cost, first-year savings, payback) already exist
  in every persisted calculation run. They only need a format that travels.
- StimaPulse branding on every shared video also puts the platform in front of
  each end customer, which makes the video a distribution channel.

Value proposition: *one button produces a short video of the customer's own
system, savings and payback, ready to send.*

## Users

| User | Need |
|---|---|
| Installer or supplier sales staff (Pro plan, permitted roles) | Get proposals seen and decided faster |
| End customer receiving the video | Understand cost, savings and payback in under a minute |
| Platform administrators | See render volume, failures, cost and quotas |

## Scope

### In the MVP

1. **One template, two formats** from the same scenes and variables:
   - vertical 1080x1920, about 45 seconds;
   - landscape 1920x1080, about 45 seconds.
   Both 30 fps H.264, no audio, aiming for under 15 MB so they share easily on
   WhatsApp.
2. **Data only from a persisted calculation run.** Never from a draft or the
   browser preview, matching [ADR-0002](ADR-0002-authoritative-runs.md).
3. **StimaPulse branding** from the canonical logo asset (`public/logo.svg`)
   and the StimaPulse colour tokens in `src/app/globals.css`: paper `#f5f4ed`,
   ink `#13241f`, moss `#275d4a`.
4. **Create video** on the results and proposal pages. The user picks
   vertical, landscape or both. Status shows *Rendering*, *Ready* or *Failed*
   with **Retry**.
5. **Download** and **Copy share link** once ready. The MP4 is stored
   privately in Vercel Blob and shared through an expiring, revocable link.
6. **Pro plan gating**, a per-organization monthly video allowance alongside
   the limits in `src/lib/billing/plans.ts`, and audit events.

### Later

- Voiceover, music and captions.
- Kiswahili and other languages.
- More templates and a template picker; editing scenes in Studio.
- Watch analytics for share links.
- Sending to WhatsApp directly from the app.
- Rendering in our own AWS account with the HyperFrames Lambda adapter.

## Storyboard

About 45 seconds. Scene layouts differ between vertical and landscape; content
and timing are the same.

| # | Scene | Variables | Time |
|---|---|---|---|
| 1 | StimaPulse logo, "Solar plan for {customerName}", site location | `customerName`, `siteName` | 4 s |
| 2 | Your power today: monthly use and bill | `monthlyKwh`, `monthlyBill` | 6 s |
| 3 | Your system: panels, battery, inverter | `pvKwp`, `batteryKwh`, `inverterKw` | 8 s |
| 4 | What it costs: upfront cost counts up | `upfrontCost` | 6 s |
| 5 | What it saves: first-year savings and payback | `year1Savings`, `paybackYears` | 9 s |
| 6 | Good to know: estimate label, tariff source and date, "savings are before maintenance and replacement costs" | `tariffSource`, `tariffDate`, `runDate` | 5 s |
| 7 | Next step: sender's name and phone, proposal reference, StimaPulse sign-off | `contactName`, `contactPhone`, `proposalRef` | 7 s |

Scene 6 is required. The workspace already labels estimates and keeps caveats
visible; a video that shows only the favourable numbers would contradict that.
When the run has no battery, scene 3 hides the battery item instead of showing
zero. When electricity prices are missing, the video cannot be created, as for
saved results.

## How it works

```
Results page -- Create video --> POST /api/runs/:runId/videos
   can(user, "video:create") + plan and quota check + idempotency key
   v
video_renders rows (queued, one per format) --> QStash job
   v
Worker builds variables JSON from the persisted run
   v
HyperFrames Cloud render (--variables-file, completion webhook)
   v
Webhook: verify signature -> copy MP4 to private Vercel Blob
   -> status ready -> audit event -> page revalidates
```

### Template

- Lives in the repository at `services/video-templates/proposal-v1/` with one
  composition per format sharing the scene sources.
- Pins one exact `hyperframes` version, as the promo video does. Upgrades are
  deliberate and rerun the snapshot tests.
- Declares its inputs with `data-composition-variables` (typed `string`,
  `number`, `image` and so on). Renders pass values with `--variables-file`;
  the design never changes per customer.

### Determinism

HyperFrames forbids network fetches, `Date.now()` and unseeded randomness
during a render. Therefore:

- Format money and dates on the server before rendering, in the project's
  currency (`KES 1,250,000`; whole numbers for currencies such as UGX).
- Bundle the StimaPulse logo and fonts with the template. No remote URLs.

### Rendering backend

Headless Chrome and FFmpeg do not fit in Vercel functions. The pilot uses
**HyperFrames Cloud** (`hyperframes cloud render` with a webhook), which needs
no infrastructure. It sends the template and the variables to HeyGen's
service, so:

- send only the fields listed in the storyboard, never the full run, uploaded
  documents or account details;
- mention the rendering subprocessor in the privacy notice before the pilot
  (see [legal](legal/));
- keep the HyperFrames Lambda adapter as the path if data must later stay in
  our own cloud account.

### Data

New table `video_renders`, added through a committed Drizzle migration (see
[MIGRATIONS.md](MIGRATIONS.md)):

| Column | Notes |
|---|---|
| `id` | primary key |
| `organization_id` | tenant scope |
| `run_id` | the persisted calculation run |
| `format` | `vertical` or `landscape` |
| `status` | `queued`, `rendering`, `ready`, `failed` |
| `template_version` | for example `proposal-v1@1` |
| `provider_job_id` | HyperFrames Cloud job |
| `blob_key` | private MP4 |
| `error` | user-safe failure reason |
| `created_by`, `created_at`, `completed_at` | |

Each video can be traced to its run and template version.

### Quality gate

CI runs `hyperframes lint` and `hyperframes check` on both formats against
fixture variable sets: long customer names, very large KES amounts, no
battery, UGX amounts and a short payback. One frame per scene is snapshotted
for visual regression.

## Security

- Server-side `can()` check; a user can render only runs from their own
  organization.
- Webhook requests are signature-verified and idempotent.
- Blob objects stay private. Share links expire and can be revoked.
- Audit events for video created, downloaded, link shared and link revoked.

## Pilot success measures

| Measure | Target |
|---|---|
| Render success rate | at least 98% |
| Time from click to ready (95th percentile) | under 3 minutes |
| Pro proposals with a video | at least 30% |
| Share links opened | baseline |
| Proposal-to-quote rate, with and without video | the deciding measure |
| Render cost per video | known and within the Pro plan margin |
| New sign-ups attributed to shared videos | baseline |

## Delivery plan

| Week | Work |
|---|---|
| 1 | Template: seven scenes in both formats, variable contract, fixtures, `lint` and `check` in CI. Branding exception in `AGENTS.md`. Done except CI wiring. |
| 2 | Pipeline: `video_renders` migration, QStash job, HyperFrames Cloud render, webhook, private Blob storage, retry and idempotency. |
| 3 | Product: Create video, format choice, status, download and share link, Pro gating, allowance, audit events, error states. |
| 4 | Pilot with the confirmed installer organization; measure, collect feedback, choose what follows (voiceover, Kiswahili, captions). |

## Risks

| Risk | Mitigation |
|---|---|
| Customer data leaves our infrastructure | Minimal fields, privacy notice, Lambda adapter as fallback |
| The video overstates savings | Required caveat scene; values only from persisted runs |
| Long text or large numbers break layouts | Fixture tests at the extremes in both formats; text fits its box |
| Installers expect their own logo | Show the sender's name and contact clearly; revisit after the pilot |
| Render cost or queue time spikes | Monthly allowance, Pro only, cost tracked per render |
| HyperFrames behaviour changes upstream | Pinned version, deliberate upgrades, snapshot tests |
