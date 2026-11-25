# Proposal videos MVP

Status: decisions confirmed on 21 October 2026. Built: the video template
(`services/video-templates/proposal-v1/`, sample renders in
[visuals/proposal-video](visuals/proposal-video/)), the render pipeline and the
**Create video** panel on the proposal page. Not built yet: share links. The
feature stays off until `PROPOSAL_VIDEOS_MODE` is set (see
[Turning it on](#turning-it-on)).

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
| Installer or supplier sales staff (permitted workspace roles) | Get proposals seen and decided faster |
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
4. **Create video** on the proposal page. The user picks vertical, landscape
   or both. Status shows *Rendering*, *Ready* (with a player) or *Failed* with
   **Try again**.
5. **Download** once ready. The MP4 is stored privately in Vercel Blob and
   served only to members of the organization. *Copy share link* (an expiring,
   revocable public link) is not built yet.
6. **Free fair-use allowance**, a per-organization monthly video allowance alongside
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
Proposal page -- Create video --> POST /api/runs/:runId/videos
   same-origin check, can(report.generate), shared free fair-use allowance, final priced run,
   rate limit
   v
proposal_videos row claimed per format (new, or a failed one reused)
   -> one unit of the monthly allowance reserved
   v
POST /v3/hyperframes/renders: template zip + variables + callback URL
   (idempotency key = row id + attempt; allowance returned if it fails)
   v
HyperFrames Cloud renders --> POST /api/webhooks/proposal-videos/:token
   v
GET /v3/hyperframes/renders/:id (the provider API decides, not the webhook)
   -> one caller copies the MP4 to private Blob -> status ready
   v
Proposal page polls GET /api/runs/:runId/videos every 6 s while rendering;
that request also re-checks renders whose webhook is late
```

The pipeline needs no QStash job: the render runs on HyperFrames Cloud, the
request that starts it is short, and lost webhooks are covered by the status
check. Code: `src/features/proposal-videos/` (variables and service),
`src/lib/video/hyperframes-cloud.ts` (API client), the routes under
`src/app/api/runs/[runId]/videos/` and
`src/app/api/webhooks/proposal-videos/`, and
`src/features/workspace/components/proposal-video-panel.tsx`.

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

New table `proposal_videos`, migration `drizzle/0040_proposal_videos.sql` (see
[MIGRATIONS.md](MIGRATIONS.md)). One row per run and format.

| Column | Notes |
|---|---|
| `id` | primary key; also the provider's `callback_id` |
| `organization_id` | tenant scope; RLS read policy for members |
| `calculation_run_id` | the persisted run; rows cascade when the run is deleted |
| `format` | `vertical` or `landscape` |
| `status` | `queued`, `rendering`, `storing` (copying the file), `ready`, `failed` |
| `template_version` | for example `proposal-v1@3` |
| `provider_render_id` | HyperFrames Cloud render |
| `callback_token` | 256-bit secret in the webhook URL, new on every attempt |
| `object_key` | private MP4 in Blob |
| `error_message` | user-safe failure reason |
| `requested_by`, `attempts`, `created_at`, `updated_at`, `completed_at` | |

Usage is counted in `usage_counters` under `proposal-video`, per calendar
month: 60 renders for every workspace (30 runs in both formats). This is a
technical fair-use safeguard, not a paid tier. Deleting a run deletes its video
files first; erasing an organization deletes them with its other stored files.

### Quality gate

- `services/video-templates/proposal-v1/build.mjs --check` runs in the unit
  tests and fails when the generated projects or upload zips are stale.
- A contract test fails when the app's variables and the template's declared
  variables differ.
- `service.integration.test.ts` runs on real PostgreSQL in CI: concurrent
  clicks start one render, the allowance stops at its limit and is returned
  when a render cannot start, racing webhooks store the file once, late
  renders are re-checked, and other organizations see nothing.
- Still manual: `hyperframes lint` and `hyperframes check` on both formats
  (they need Chrome), and visual checks with long names, no battery and
  payback beyond the analysis period. These were run for this release.

## Security

- Server-side `can()` check; a user can render only runs from their own
  organization.
- HyperFrames Cloud webhooks are not signed. The webhook ignores its body:
  an unguessable per-attempt token selects the row and the render's state is
  read back from the provider API with our key before anything is stored.
- Blob objects stay private and are streamed only after a membership check.
- Audit events: `report.generate` (metadata `kind: proposal-video`) when a
  render starts, and `proposal-video.download` on each download.

## Pilot success measures

| Measure | Target |
|---|---|
| Render success rate | at least 98% |
| Time from click to ready (95th percentile) | under 3 minutes |
| Proposals with a video | at least 30% |
| Share links opened | baseline |
| Proposal-to-quote rate, with and without video | the deciding measure |
| Render cost per video | known and within service capacity |
| New sign-ups attributed to shared videos | baseline |

## Delivery plan

| Week | Work |
|---|---|
| 1 | Template: seven scenes in both formats, variable contract, fixtures. Branding exception in `AGENTS.md`. **Done.** |
| 2 | Pipeline: `proposal_videos` migration, HyperFrames Cloud render, webhook, private Blob storage, retry and idempotency. **Done.** |
| 3 | Product: Create video, format choice, status, download, shared free fair-use allowance, audit events, error states. **Done.** Share links remain. |
| 4 | Pilot with the confirmed installer organization; measure, collect feedback, choose what follows (voiceover, Kiswahili, captions). |

## Turning it on

1. Create a HeyGen API key for the account that pays for renders.
2. Set `PROPOSAL_VIDEOS_MODE=hyperframes-cloud` and `HEYGEN_API_KEY` in the
   deployment. `APP_BASE_URL` and `BLOB_READ_WRITE_TOKEN` are also required;
   the app refuses to start without them in this mode.
3. Apply migration `0040_proposal_videos` through the usual database release.
4. Name HeyGen as a rendering subprocessor in the privacy notice. Only the
   variables in the storyboard leave StimaPulse, plus the sender's name and
   the organization's contact email (or the sender's email when the
   organization has none).
5. Open a final, priced proposal on any organization and create both
   formats. The first render confirms the account, key and webhook URL.

After a template change: edit `src/`, run `node build.mjs`, run `hyperframes
lint` and `check` on both projects, bump `TEMPLATE_VERSION` in
`src/features/proposal-videos/service.ts`, and commit the regenerated projects
and zips.

## Risks

| Risk | Mitigation |
|---|---|
| Customer data leaves our infrastructure | Minimal fields, privacy notice, Lambda adapter as fallback |
| The video overstates savings | Required caveat scene; values only from persisted runs |
| Long text or large numbers break layouts | Fixture tests at the extremes in both formats; text fits its box |
| Installers expect their own logo | Show the sender's name and contact clearly; revisit after the pilot |
| Render cost or queue time spikes | Shared monthly fair-use allowance; cost tracked per render |
| HyperFrames behaviour changes upstream | Pinned version, deliberate upgrades, snapshot tests |
