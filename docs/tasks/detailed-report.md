# Task: Well-detailed downloadable report with 7/14/30/60-day graphs, pie charts, and a buyer-convincing section

## Absolute rule for whoever implements this

Strict NO em dashes and NO en dashes anywhere - code, comments, copy, docs,
commit messages. Use plain hyphens or rewrite the sentence. The repo enforces
this with `npm run check:dashes` (part of `npm run lint`); it must pass. Do a
final grep for the characters U+2013 and U+2014 before opening the PR.

## Context

SafariCharge V2: Next.js 16 (App Router, Turbopack, `proxy.ts` middleware),
React 19, strict TypeScript, Drizzle + Neon Postgres, Neon Auth. Per `AGENTS.md`,
read the relevant guide in `node_modules/next/dist/docs/` before writing Next
code.

What already exists (do NOT rebuild from scratch - extend it):

- Engineering report page, rendered ENTIRELY from the immutable persisted run
  (ADR-0003): `src/app/workspace/projects/[scenarioId]/report/[runId]/page.tsx`.
  It already has an executive summary, input assumptions, 24-hour results, pie
  charts (`EnergyDonut`), battery behavior, financial indicators, resilience,
  warnings, and a validation statement. Its only download today is a machine
  JSON record (`/api/runs/[runId]/export`).
- Buyer-facing proposal page:
  `src/app/workspace/projects/[scenarioId]/proposal/[runId]/page.tsx` - cover,
  "Our recommendation", "Your energy story" (pie charts), "Commercial value"
  (saving, payback, NPV, lifetime saving). It uses `PrintReportButton`.
- Print to PDF: `src/features/workspace/components/print-report-button.tsx`
  (`window.print()`), with `@media print` rules in `src/app/globals.css`.
- Pie charts: `src/features/workspace/components/energy-donut.tsx`, fed by
  `src/domain/energy-insights.ts`.
- Multi-day outlook engine: `runMultiDay(draft, catalog, days)` in
  `src/features/workspace/multi-day.ts` (works for any day count; SOC carries
  across days; per-day weather and demand variation from seeds).
- Multi-day chart: `src/features/workspace/components/multi-day-timeline.tsx`
  (7 days -> per-day card grid; other counts -> daily-summary bar chart).
- Day selector currently offers `[7, 14, 30]` in
  `src/features/workspace/components/simulation-cockpit.tsx` (around line 490).

## Goal

Give the user a single, genuinely downloadable, well-detailed report that:

1. Is clearly downloadable as a PDF from the report page (not only a JSON
   record).
2. Includes the multi-day outlook graphs at 7, 14, 30, AND 60 days.
3. Includes the pie charts (already present - keep them, and make sure they
   render in the printed/downloaded output).
4. Has a distinct section written to convince the buyer (the investment case).

## Requirements

### 1. Add 60-day support

- Add `60` to the outlook day options: `[7, 14, 30, 60]` in
  `simulation-cockpit.tsx`. `runMultiDay` already supports arbitrary counts.
- Confirm `multi-day-timeline.tsx` renders 60 acceptably via the daily-summary
  path (bar widths, and the label-every-N-days logic already uses
  `Math.ceil(data.days / 10)`). Adjust spacing if 60 looks cramped.

### 2. Put the 7/14/30/60-day graphs in the report

The report must stay reproducible: the same run id must always produce the same
document. `runMultiDay` takes a `PlanDraft` plus catalog and uses seeds, but the
run stores engine `inputs`, not a `PlanDraft`. Resolve this determinism gap -
pick ONE and note it in the PR:

- (Preferred) Persist a multi-day daily-summary (for 7/14/30/60, or a single
  60-day series the report can slice) into the run `outputs` at calculation
  time, so the report reads it straight from the immutable run. This keeps the
  "render only from the persisted run" rule intact. Requires touching the run
  producer and the outputs type/schema.
- (Alternative) Store the `PlanDraft` and its seeds on the run so the report can
  recompute `runMultiDay` deterministically at render time. Same-run-same-output
  only holds if the seeds are fixed and stored.

Do NOT compute the multi-day outlook from live UI state in the report. Add a
"Multi-day outlook" section to the report with the graphs and a short readout
(for example: worst-day renewable share, days with grid import, SOC range across
the horizon).

### 3. Make the detailed report downloadable

- Put a prominent `PrintReportButton` ("Download or print PDF") on the report
  page toolbar (keep the JSON export as a secondary "Download data record").
- Verify the printed output is complete and clean: `@media print` hides the
  toolbar and nav (`.no-print`), the pie charts and multi-day SVGs render, and
  sensible page breaks fall between major sections (avoid breaking a chart or a
  table row across pages; use `break-inside: avoid`). Add print CSS as needed.
- Keep the browser-print-to-PDF approach (no heavy server PDF dependency).
  Only if the team explicitly wants a one-click server-generated PDF file,
  raise it separately - it adds a headless-browser dependency and Vercel
  function-size and cold-start cost, so it is out of scope here unless approved.

### 4. Buyer-convincing section

- Add a clearly labeled investment-case section to the report (for example
  "The case for this system" or "Why this is worth it"), written in plain,
  confident, buyer-facing language, backed only by the run's own numbers:
  first-year and lifetime saving, simple payback, NPV, IRR, LCOE, renewable
  share, CO2 avoided, and resilience. No new claims beyond what the run
  computed; if a value is unavailable, say so plainly rather than inventing it.
- The proposal page already carries buyer messaging. Either reuse its section
  components in the report, or factor the shared "commercial value" and "energy
  story" pieces into small components used by both pages so they do not drift.
  Make sure the buyer section also appears in the printed/downloaded output.

## Guardrails

- Feature branch, open a PR, do NOT merge to main without the owner's approval.
- All green before the PR: `npm run lint && npm run typecheck && npm test &&
  npm run build`. Add or update tests: multi-day-in-report determinism (same run
  -> identical outlook data), any new outputs-schema fields, and rendering of the
  new report sections.
- Match the existing compact, commented code style.
- If a DB migration or run-outputs schema change is needed, generate it with
  `npm run db:generate` but do NOT apply it to production - note in the PR that
  the owner applies it (as was done for migration 0003). Bump the domain schema
  version if the run outputs shape changes, and keep existing stored runs
  readable (older runs without the multi-day field should still render, showing
  the outlook as unavailable rather than crashing).
- Re-read the "Absolute rule" at the top before committing: zero em or en dashes.
