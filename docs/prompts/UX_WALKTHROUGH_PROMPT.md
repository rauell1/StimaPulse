# Prompt: signed-in UX walkthrough with pictures and video

Paste the block below into a **new** Claude Code session on this repository.
Start a new session after changing `E2E_AUTH_EMAIL` or `E2E_AUTH_PASSWORD`,
because environment changes only reach new sessions.

Before starting, check that the environment's network policy allows the target
host (for example `stimapulse.com`, or `*.vercel.app` for a preview).

---

```text
Goal: confirm StimaPulse is simple for any first-time user, from first visit to
finished proposal, and produce pictures and a video of how it looks and works.
Work on branch claude/<new-branch>, commit, push, and open a draft PR.

0. Setup
- Read AGENTS.md, README.md, docs/NAVIGATION.md, docs/CALCULATE_WORKFLOW.md and
  docs/VISUAL_GUIDE.md first.
- Install the skills by cloning https://github.com/cathrynlavery/diagram-design
  and https://github.com/heygen-com/hyperframes into the scratchpad, then run
  `claude plugin marketplace add <clone>` and
  `claude plugin install diagram-design@diagram-design` and
  `claude plugin install hyperframes@hyperframes`. If the skills don't load in
  this session, read their SKILL.md files from the clones and follow them.
- Target: BASE = $E2E_BASE_URL if set, otherwise https://stimapulse.com. Use the
  pre-installed Chromium (/opt/pw-browsers/chromium) with Playwright from the
  scratchpad. Never print the password.

1. Sign in
- POST $BASE/api/auth/sign-in/email with {email: $E2E_AUTH_EMAIL, password:
  $E2E_AUTH_PASSWORD} and an Origin header matching BASE, then save
  storageState. Also sign in once through the visible form to judge it as a user.
- If sign-in fails, stop and report the exact status and message. Do not guess
  passwords or retry repeatedly.

2. Walk every page as a new user, on desktop (1440x900) and phone (Pixel 7)
- Start at /workspace and only navigate through visible links and buttons first,
  the way a user would. Then visit any route below that the clicks never
  reached, and note it as hard to find.
- Routes: /workspace, /workspace/projects, /workspace/projects?new=1, a project
  /workspace/projects/[scenarioId] and its /assessment, /report/[runId] and
  /proposal/[runId], /workspace/projects/compare, /workspace/decisions?scenario=,
  /workspace/equipment, /workspace/microinverters, /workspace/electricity-prices,
  /workspace/simulate, /workspace/water, /workspace/assistant, /workspace/support,
  /workspace/plan, /workspace/subscription, /workspace/team,
  /workspace/organization, /workspace/account, /account. Visit /workspace/admin/*
  only if the account has access, and say so.
- Complete one real journey: new assessment, your power needs, your system,
  review and save, Calculate my system, wait for results, open the report and
  proposal, start Word and PDF downloads, open Quotes and costs. Use a clearly
  named test project ("UX walkthrough <date>") and do not delete other data.
- On each page record: its one purpose, the primary next action, whether a
  newcomer would understand the words and numbers, empty, loading and error
  states, dead ends, broken links, console errors, layout overflow at 320px and
  keyboard focus. Screenshot every page and state.

3. Judge simplicity and flow
- Score each page 1 to 5 for clarity, next step obvious, visuals easy to read,
  and works on a phone. List the top 10 problems by user impact, each with a
  screenshot, the page, why it confuses a newcomer, and a concrete fix.
- Check that charts and results lead with the plain answer (cost, savings,
  payback), label estimates, and keep detail behind "View details".

4. Fix what is small and safe
- Fix clear, low-risk UI problems (wording, alignment, contrast, spacing, broken
  links, missing empty states) using existing tokens in src/app/globals.css.
  Follow AGENTS.md branding rules. Note that unlayered global CSS overrides
  Tailwind utilities, so use the `!` modifier where needed.
- Leave larger redesigns as written proposals in the PR.
- Run npm run lint, npm run typecheck, npm test and the relevant Playwright
  specs before pushing, and re-screenshot after each fix.

5. Pictures (diagram-design skill)
- Create a signed-in user journey diagram based on what you actually clicked,
  with screenshots as thumbnails where they help, and a page map of the
  workspace navigation. Use the StimaPulse skin: paper #f5f4ed, ink #13241f,
  moss #275d4a, acid #d9f95f. Keep within the skill's complexity budget, split
  into overview and detail when needed, and run its self-check.
- Add before and after screenshots for every fix.

6. Video (HyperFrames skill)
- Make a 45 to 75 second 16:9 product walkthrough from the real screenshots:
  sign in, Home, new assessment steps, calculating, results, proposal, quotes.
  Use short on-screen captions in plain language, brand colours, and gentle
  zooms on the important parts of each screen. Bundle GSAP and fonts locally,
  because the renderer cannot reach CDNs. Run `npx hyperframes check`, review a
  contact sheet, then render the MP4.
- Optionally make a 15 second 9:16 cut for social media.

7. Deliver
- Save everything under docs/visuals/walkthrough/ and update
  docs/VISUAL_GUIDE.md with the findings table, scores, diagrams, video link,
  and what was fixed versus proposed.
- Send me the key pictures and the video, and summarize the top problems and
  what you changed.
```
