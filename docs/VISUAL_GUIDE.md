# Visual guide

Pictures of how StimaPulse works, for onboarding, sales conversations and
marketing. Diagrams were made with the
[diagram-design](https://github.com/cathrynlavery/diagram-design) skill using a
StimaPulse skin (paper `#f5f4ed`, ink `#13241f`, moss `#275d4a`). The promo video
was made with [HyperFrames](https://github.com/heygen-com/hyperframes).

## Customer journey

![From a first visit to a supplier-ready proposal](diagrams/customer-journey.png)

Source: [diagrams/customer-journey.html](diagrams/customer-journey.html)

1. Visitors land on the website and can try the free estimate without an account.
2. Sign-in is for invited accounts. Anyone else joins the waitlist.
3. In the workspace, **Home** continues the current project or starts one.
4. **New assessment** has three steps: your power needs, your system, review and
   save. The draft saves as you work.
5. **Calculate my system** runs on the server, so the customer can leave the page.
6. Results show upfront cost, first-year savings and payback.
7. The proposal downloads as Word or PDF (Pro plan) and feeds supplier quotes.

## System architecture

![How StimaPulse is put together](diagrams/system-architecture.png)

Source: [diagrams/system-architecture.html](diagrams/system-architecture.html)

One Next.js app on Vercel serves pages, APIs and calculations. Neon Auth handles
sign-in, Neon Postgres stores projects and runs, Upstash QStash runs background
jobs by calling the app back, and Vercel Blob keeps uploads and reports private.
NVIDIA models power the assistant and document reading. The Python solar service
is optional. See [ARCHITECTURE.md](ARCHITECTURE.md) for detail.

## Promo video

[stimapulse-promo.mp4](visuals/stimapulse-promo.mp4): 24 seconds, 1920x1080, no
audio. Scenes: logo, the four answers from one bill, the free calculator on desktop
and phone, the three assessment steps, and the call to action. All copy comes from
the live website.

To edit and re-render, copy `docs/visuals/promo-video` somewhere outside the repo,
add a `fonts/` folder with `Inter-Regular.otf`, `Inter-SemiBold.otf`,
`Inter-Bold.otf`, `LiberationSerif-Bold.ttf` and `LiberationSerif-BoldItalic.ttf`
(both families are SIL Open Font License), then run `npm run check` and
`npm run render`.

## First-view screenshots

Captured from https://stimapulse.com on 17 October 2026.

| Page | Screenshot |
|---|---|
| Home, desktop | ![Home](visuals/first-view/desktop-home.jpg) |
| How it works | ![How it works](visuals/first-view/desktop-how-it-works.jpg) |
| Sign in | ![Sign in](visuals/first-view/desktop-auth-sign-in.jpg) |
| Home, phone, first visit | ![Phone first visit](visuals/first-view/mobile-home-first-visit.jpg) |

### First-view observations

- **Cookie banner (fixed).** The banner, the floating "Cookie Settings" button and
  the preferences dialog were navy and orange with emoji. They now use the
  StimaPulse surface, ink, moss and acid tokens, and the phone banner is more
  compact. Note that the site's unlayered global CSS (`button { font: inherit }`,
  `p { text-align: justify }`) overrides Tailwind utilities, so these components
  mark font and alignment utilities important. The global justify rule itself
  turned out to be a print rule that leaked into screen styles; it is now
  removed (see the signed-in walkthrough below).
- **Sign-in headline (fixed).** The right-hand panel heading was justified by the
  global `p, li, dd, blockquote { text-align: justify }` rule, which stretched word
  gaps. Auth pages now align text to the start and balance the headline.
- **Signed-in workspace.** Captured in the
  [signed-in walkthrough](#signed-in-walkthrough-17-oct-2026) below.

## Signed-in walkthrough (17 Oct 2026)

How StimaPulse looks and works for someone signing in for the first time,
from sign-in to a finished proposal: pictures, a video, page scores, and what
was fixed versus proposed.

- **Walkthrough date:** 17 Oct 2026, on https://stimapulse.com.
- **Account:** the E2E test account (Free plan, organization owner, no platform
  admin access). `/workspace/admin` redirects this account to Home, so admin
  pages other than the owner catalog were not reviewed.
- **Devices:** desktop 1440x900, Pixel 7, and a 320px wide phone check.
- **Test data:** one new project, `UX walkthrough 2026-10-17`, with the option
  `Main building backup plan`. No other data was changed or deleted.

Everything lives under [`visuals/walkthrough/`](visuals/walkthrough/):

| Folder | Contents |
| --- | --- |
| `screens/journey/` | The real journey, in order, from sign in to Quotes and costs |
| `screens/desktop/`, `screens/phone/` | Every audited route at 1440x900 and on a Pixel 7 |
| `fixes/` | Before and after images for each fix in this change |
| `diagrams/` | Journey map and page maps (HTML source plus PNG) |
| `video/` | The 16:9 walkthrough, the 9:16 social cut, and their HyperFrames source |
| `audit-summary.json` | Machine-readable results for every route and device |

Email addresses and session details are masked in the account and team
screenshots.

### Video

- [Walkthrough, 16:9, 72.5 s](visuals/walkthrough/video/stimapulse-walkthrough.mp4):
  sign in, Home, new project, the three assessment steps, calculating,
  results, proposal and quotes. Built only from real screenshots, with short
  captions and gentle zooms in StimaPulse colours.
- [Social cut, 9:16, 15 s](visuals/walkthrough/video/stimapulse-walkthrough-vertical.mp4).
- Source: `video/source/` (HyperFrames compositions; GSAP and fonts are bundled
  locally). Re-render with `npx hyperframes render` inside a source folder.

The screens in the video were captured before the fixes below, so they show
the product as a first-time user saw it on the walkthrough date.

### Diagrams

**Journey map.** The six stages actually clicked through, with how a newcomer
is likely to feel at each one. The low point is Review and calculate.

![Journey map](visuals/walkthrough/diagrams/journey-overview.png)

**Page map, overview.** The sidebar groups and the pages that no visible link
reaches.

![Page map overview](visuals/walkthrough/diagrams/page-map-overview.png)

**Page map, inside a project option.** The five-stage project journey. The full
engineering report is reachable only from a small badge in calculation history.

![Page map detail](visuals/walkthrough/diagrams/page-map-project.png)

### How the walkthrough was done

1. Signed in through `POST /api/auth/sign-in/email` (status 200) and once
   through the visible form (2.1 s to Home).
2. Starting at `/workspace`, followed only visible links. That reached 28
   routes. The listed routes it never reached are marked "hard to find" below.
3. Audited each route on desktop, Pixel 7 and 320px for console errors, failed
   requests, horizontal overflow, the first keyboard focus stops, and page
   height.
4. Completed one real journey: new project, Your power needs, Your system,
   Review and calculate, Calculate my system, results, report, proposal, Word
   and PDF, and every Quotes and costs tab.

**Health results.** Every route returned 200 with **no console errors, no
failed requests and no horizontal overflow at 320px**, on all three devices.
Visible focus rings were present on every control tested.

**Downloads.** Word and PDF both returned `403 upgrade_required` ("Word and PDF
proposals are included with Pro"), so they could not be downloaded on the Free
plan. "Download data (JSON)" works.

### Page scores

Scores run from 1 (poor) to 5 (excellent), from the point of view of someone
who has never used StimaPulse. "Phone" combines Pixel 7 and the 320px check.
Scores describe the pages as found, before this change.

| Page | One purpose | Primary next action | Clarity | Next step obvious | Visuals easy to read | Phone |
| --- | --- | --- | --- | --- | --- | --- |
| Sign in `/auth/sign-in` | Sign in | Sign in | 5 | 5 | 4 | 4 |
| Home `/workspace` | Continue the current project | Review recommendation | 4 | 5 | 4 | 4 |
| Projects `/workspace/projects` | Find or create a project | New project | 4 | 4 | 4 | 4 |
| New project dialog `?new=1` | Name it and choose systems | Create project | 4 | 5 | 3 | 4 |
| Your power needs (step 1) | Enter bill price and use | Continue to your system | 3 | 4 | 3 | 3 |
| Your system (step 2) | Review the suggested system | Review and calculate | 2 | 3 | 2 | 3 |
| Review and calculate (step 3) | Check estimate, then calculate | Calculate my system | 3 | 2 | 3 | 3 |
| Project option `/projects/[id]` | See the recommendation | Open proposal | 2 | 4 | 3 | 3 |
| Engineering report `/report/[runId]` | Read full results | Open proposal | 3 | 3 | 3 | 2 |
| Proposal `/proposal/[runId]` | Share the proposal | Request supplier quotes | 4 | 3 | 4 | 3 |
| Quotes and costs `/workspace/decisions` | Pick one delivery task | Supplier quotes | 3 | 3 | 4 | 4 |
| Compare `/workspace/projects/compare` | Compare two options | None (redirects to Projects) | 2 | 2 | 3 | 3 |
| Equipment `/workspace/equipment` | Manage your own models | Save private equipment revision | 3 | 3 | 3 | 3 |
| Microinverters `/workspace/microinverters` | Size a microinverter system | Download calculation and quotation | 3 | 3 | 3 | 3 |
| Electricity prices `/workspace/electricity-prices` | Price tracker status | Refresh status | 2 | 2 | 3 | 4 |
| Try an idea `/workspace/simulate` | Test without saving | Start new simulation | 3 | 4 | 3 | 3 |
| Water and pumping `/workspace/water` | Plan borehole energy | None visible | 2 | 2 | 3 | 3 |
| Assistant `/workspace/assistant` | Ask StimaPulse AI (opens on Home) | Suggested question | 3 | 3 | 4 | 4 |
| Support `/workspace/support` | Report a problem | Send request | 5 | 5 | 4 | 4 |
| Plan and usage `/workspace/subscription` | See allowance, request a plan | Request this plan | 4 | 4 | 4 | 4 |
| Your team `/workspace/team` | Invite teammates | Send invitation | 4 | 4 | 4 | 4 |
| Organization settings | Branding and details | Save changes | 4 | 4 | 4 | 4 |
| Account `/workspace/account` | Profile, sessions, email | Save preferences | 4 | 4 | 4 | 4 |
| Account `/account` | Same as above, outside the workspace | Save preferences | 2 | 2 | 2 | 3 |
| Catalog and prices `/workspace/admin/catalog` | Owner equipment catalog | + Add Inverter | 3 | 3 | 3 | 2 |

**Hard to find:** `/workspace/projects/compare` (redirects to Projects unless
it has query parameters; the visible "Compare" link goes to
`/workspace/projects?compare=`), `/workspace/electricity-prices`,
`/workspace/assistant` (opens Home with the AI panel) and `/account`. Clicks never
reached any of them. `/account` duplicates `/workspace/account` but has no
workspace navigation, an unstyled heading and no page padding, so it is a dead
end. Active sessions on both account pages show raw browser user-agent strings
rather than a readable device name.

**Results lead with the plain answer?** The Review step and the engineering
report open with upfront cost, yearly savings and payback, label them
"Estimate", and keep detail behind "View system and calculation details". The
project option page did not (fixed below). The proposal hero shows first-year
saving but not upfront cost or payback (proposed below).

### Top 10 problems by user impact

| # | Page | Problem | Why it confuses a newcomer | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Review and calculate | Calculate was blocked twice by six required fields (assessment name, price source, date checked, prices apply from, confirmation tick) that sit below eight warning cards. Feedback was only the browser's "Please fill in this field", and editing the price source silently clears the tick. ([screen](visuals/walkthrough/screens/journey/08-calculate-blocked-required-fields.jpg)) | The user presses the main button and nothing happens. | Move "Name and confirm your price" to the top of step 3, prefill the name from the project and "Prices apply from" from the bill month, and list missing fields beside the button. | Date checked now defaults to today. Rest proposed. |
| 2 | Project option | While calculating, the result card said "Your results are not ready yet. Complete your assessment…" with a "Continue assessment" button, next to a "Calculating…" button. ([before](visuals/walkthrough/fixes/02-calculating-before.png), [after](visuals/walkthrough/fixes/02-calculating-after.png)) | It reads as if the assessment failed or is incomplete. | Show "Calculating your results" with a plain wait message and no assessment link. | **Fixed** |
| 3 | Project option | Results opened with "Solar PV Capacity", "Battery Storage (BESS)", "Energy Dispatch & Grid Interaction", and never showed the upfront cost. ([before](visuals/walkthrough/fixes/01-results-summary-before.png), [after](visuals/walkthrough/fixes/01-results-summary-after.png)) | The plain answer (cost, savings, payback) is missing or buried under jargon. | Lead with the same upfront cost, yearly savings and payback summary as the report, use plain labels, keep energy detail behind "View energy and savings details". | **Fixed** |
| 4 | Review step, report, Word/PDF | "What limits this result?" showed a raw code (`curtailment-no-export`) as a title, repeated one limit twice, and listed four identical "Equipment compatibility is not assessed" cards. On the walkthrough run: 8 items, now 4. ([before](visuals/walkthrough/fixes/03-findings-before.png), [after](visuals/walkthrough/fixes/03-findings-after.png)) | Codes look like errors, and repetition hides the important limits. | Plain titles for every engine warning, no duplicates, one grouped compatibility item. Also applies to the Word and PDF proposal tables. | **Fixed** |
| 5 | Your system (step 2) | The step leads with "hybrid 1P system", exact model codes, MPPT, Voc and BMS checks; the budget cost is a small line further down. ([screen](visuals/walkthrough/screens/journey/06-your-system.jpg)) | A newcomer cannot tell whether the suggestion is good or what it costs. | Open with a plain card ("About 10.5 kW of solar, a 13.8 kWh battery, about KES 1.9 million"), and move checks and models into "View details". | Proposed |
| 6 | Project journey | "3. Results" returns to the project summary. The report opens only from a history badge, and the first badge opened the **quick estimate** (browser preview) rather than the final calculation. History rows show engine names such as `StimaPulse-preview-ts v1.1.0`. ([screen](visuals/walkthrough/screens/journey/12-first-report-badge-quick-estimate.jpg)) | The user lands on a "preliminary" report straight after calculating. | Point "3. Results" at the latest final report; label or hide preview rows ("Quick estimate"); replace engine names with plain words. | Proposed |
| 7 | Engineering report, proposal | The report is about 15,300px tall on desktop and 26,500px at 320px. Six toolbar buttons come first, with "Upgrade for Word and PDF" leading; on phones they fill the first screen. | The next step is not obvious and the page feels endless on a phone. | One primary action ("Open proposal"), the rest in a "More" menu; collapse long sections by default on small screens. | Proposed |
| 8 | Free plan paths | The main "Request supplier quotes →" button and five of the six Quotes and costs tabs lead to Pro walls with no badge, and Word and PDF return 403. | Repeated dead ends after the user has done the work. | Mark Pro tabs with a "Pro" badge; on Free, make the main button "Share the web proposal"; explain Word and PDF before the click. | Proposed |
| 9 | Whole app | Paragraphs were justified everywhere, leaving wide word gaps in cards, dialogs and intros. The cookie banner and its trigger used orange and navy, and the trigger's label covered sidebar navigation on each load. ([justify](visuals/walkthrough/fixes/04-justify-before.png) to [after](visuals/walkthrough/fixes/04-justify-after.png); [cookie](visuals/walkthrough/fixes/08-cookie-before.png) to [after](visuals/walkthrough/fixes/08-cookie-after.png); [trigger](visuals/walkthrough/fixes/09-cookie-trigger-before.png) to [after](visuals/walkthrough/fixes/09-cookie-trigger-after.png)) | Text is harder to read; the banner does not look like StimaPulse. | Remove the leaked print rule; StimaPulse tokens for the banner (from #262; the `08-cookie-after` image shows an earlier in-browser preview); keep the trigger compact until hover or focus. The banner still overlaps the StimaPulse AI button on desktop (proposed: raise the AI button while the banner is open). | **Fixed** (overlap proposed) |
| 10 | Navigation and wording | Pages reached only by URL (Compare, Electricity prices, Assistant); `/account` is a dead end without navigation. "Water-energy intelligence." and "Run the day before you build it." do not say what the page does; Water and pumping has no visible primary action; step 1 starts the electricity price at 0. | Newcomers cannot find or understand these tools. | Link Compare from Projects; move Electricity prices under Quotes and costs, Prices and sources; plain headings ("Plan borehole pumping", "Try a change without saving"); start price empty with "From your bill"; redirect `/account` to `/workspace/account`. | Proposed |

### Fixed in this change

Each fix uses existing tokens and classes; before and after images are in
`visuals/walkthrough/fixes/`.

| Fix | Files | Before / after |
| --- | --- | --- |
| Project results lead with upfront cost, yearly savings and payback; plain equipment labels; energy detail behind "View energy and savings details" | `src/app/(dashboard)/workspace/projects/[scenarioId]/page.tsx`, `result-summary.tsx`, `globals.css` | `01-results-summary-*` |
| Calculating state no longer says "Continue assessment" | same page | `02-calculating-*` |
| Plain finding titles, no duplicates, grouped compatibility checks (screen, Word and PDF) | `src/domain/calculation-explanation.ts` (+ unit test) | `03-findings-*` |
| Removed a print-only `text-align: justify` rule that leaked into screen styles | `src/app/globals.css` | `04-justify-*` |
| The workspace's first Tab stop was a skip link to `#main-content`, which does not exist there; the root skip link is now hidden in the workspace so the first stop is the working `#ws-main` link | `src/app/globals.css` | `05-skip-link-*` |
| Sentence-case labels in Your power needs (Peak rate, Demand charge, Outage duration…) | `plan-stepper.tsx` | `06-labels-*` |
| "Choose another option" in Quotes and costs now reads "Switch to a different project option" | `decisions/page.tsx` | `07-quotes-link-*` |
| Cookie trigger stays compact until hover or focus, so it no longer covers sidebar navigation (banner colours came with the cookie restyle in #262) | `FloatingConsentTrigger.tsx` | `08-cookie-*`, `09-cookie-trigger-*` |
| "Date checked" defaults to today (UTC, matching the server check) | `tariff-evidence-fields.tsx` | Not pictured |

**How the after images were made.** No preview deployment was available, so
the after images show the live page with this change applied in the browser.
Images `01` and `03` insert the real HTML rendered by the changed
`ResultSummary` and `CalculationExplanation` components, using the walkthrough
run's saved data. The others apply the same CSS or text change. Re-capture
these after deployment to confirm.

### Proposed, larger changes

1. **Step 3 as a checklist.** Put naming and price confirmation first, then
   the estimate, then warnings grouped as "Check with your installer".
2. **Step 2 plain summary.** Show one plain system summary with cost; move
   catalog models, compatibility checks and battery performance into details.
3. **One results destination.** "3. Results" opens the latest final report;
   history hides preview runs by default.
4. **Shorter report on phones.** Collapse report sections after the summary;
   use a single sticky "Open proposal" action.
5. **Proposal hero.** Add upfront cost and payback next to first-year saving.
6. **Free plan honesty.** Badge Pro features before the click, and offer the
   free web proposal as the main share action.
7. **Navigation.** Link Compare, Electricity prices and the Assistant from
   the pages that need them; rename the Water and Try an idea headings to say
   what they do; send `/account` to `/workspace/account`; show sessions as
   "Chrome on Windows, last used …" instead of user-agent strings.

### Verification

- `npm run lint`, `npm run typecheck`, `npm test` (1,268 passed, 113 skipped).
- Playwright against production (`E2E_BASE_URL=https://stimapulse.com`, saved
  session): `authenticated-workspace` 23 of 24 passed on the first run; the
  320px control check failed once on `/workspace/plan` while the page was still
  loading and passed on an immediate re-run. `public-small-screens` passed.
  These runs test the live site, not this branch, because the app cannot start
  locally without database and auth secrets.
- Diagrams: the diagram-design self-check and geometry check report 0
  findings.
- Video: `npx hyperframes check` passes (lint, runtime, layout, motion; 7/7
  text checks pass WCAG AA) for both cuts.
