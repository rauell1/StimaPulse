# Task: make multi-day outlook days genuinely differ

You are working in the SafariCharge V2 repo. Read `docs/CONTINUATION_BRIEF.md` first,
then follow it. Work on a feature branch, verify green, open a PR - do not merge to main
without asking Roy.

## Problem

On the simulate screen (`/workspace/simulate`), the "Multi-day outlook" section (7/14/30
day view) shows days that look almost identical: the solar (green) peaks are the same
height every day, the battery SOC (teal) flat-tops at 100% every day on the same
trajectory, and "Avg demand" is exactly 30.0 kWh/day for every span. The seeded
load/solar/EV variation exists but is not visually distinct day to day.

The goal is for each day in the multi-day view to look genuinely different - some sunnier,
some cloudier, with visibly different SOC trajectories and demand - while staying fully
reproducible and physically honest.

## Likely root causes (verify before changing; do not assume)

1. **Solar cloud variation is too mild and too uniform at the DAY level.**
   - `src/domain/solar-clouds.ts`: `cloudFactorProfile` applies per-hour smoothed uniform
     noise around the SAME mean every day (default `cloudinessPct` 30). Daily solar totals
     therefore cluster (~40-41 kWh) and midday peaks stay near clear-sky. There is no
     per-day "weather" state, so no day is meaningfully sunny vs overcast.
   - Consider a per-DAY cloud amount (a day-level base cloudiness drawn from a
     distribution, optionally autocorrelated across days so cloudy spells last a few days),
     combined with the existing intra-day structure. Result: some days should be clearly
     high-solar, others clearly low-solar.

2. **Daily DEMAND total is renormalized to exactly `dailyKwh` every day.**
   - `src/domain/load-profiles.ts`: `variedLoadProfile` renormalizes to the stated
     `dailyKwh`, so only the shape varies and every day sums to the same total (hence
     "Avg demand 30.0" always). Decide whether to let the daily total vary day to day (e.g.
     +/- a seeded fraction) so consumption differs across days, while keeping the user's
     stated value as the mean. Keep this configurable/honest.

3. **SOC saturating at 100% flat-top every day.**
   - Once solar varies more (cause 1), cloudy days will not fully refill the battery, so
     SOC trajectories will differ naturally. Confirm this cascades; do not force it.

## Where to look

- `src/features/workspace/multi-day.ts` (per-day seeds, SOC carryover)
- `src/features/workspace/components/multi-day-timeline.tsx` (the chart)
- `src/domain/solar-clouds.ts`, `src/domain/load-profiles.ts`, `src/domain/rng.ts`
- `src/domain/engine/solar.ts` (applies `cloudFactorByHour`; inverter clipping)
- `src/features/workspace/plan-draft.ts` (`cloudinessPct`/`loadVariabilityPct`/seeds,
  `draftToPreviewInputs`)
- Tests: `src/domain/solar-clouds.test.ts`, `load-profiles.test.ts`,
  `src/features/workspace/multi-day.test.ts`

## Hard constraints (non-negotiable, from the brief)

- **Determinism**: all variation must be SEEDED (`mulberry32`, no `Math.random`). Same day
  number => identical result. New per-day weather must derive from the day's seed.
- **Energy conservation** stays enforced; engine fixtures F1-F12 must stay green. The
  `cloudFactorByHour` input must keep defaulting to clear sky so fixtures/existing inputs
  are unchanged.
- Do not weaken the validated engine's physics. Variation belongs in the input-generation
  layer (`draft -> inputs`), not in the engine core.
- House rule: no em dashes anywhere (`npm run check:dashes` must pass).
- Run and pass: `npm run lint && npm run typecheck && npm test && npm run build`. Keep CI green.
- Add/extend unit tests for any new variation logic.

## Definition of done

- In the multi-day outlook, days are visibly distinct: daily solar totals have a real
  spread (sunny days clearly higher than cloudy days), SOC daily trajectories differ (not
  an identical flat-top every day), and demand differs day to day if daily-total variation
  is adopted.
- Prove it with a quick numeric check (a throwaway script is fine): over ~14 days, report
  per-day solar kWh, demand kWh, and SOC min/max, and show a meaningful standard deviation
  across days (not ~0). Include those numbers in the PR description.
- Still deterministic per day, energy-conserving, fixtures green, single-day view still
  sensible.
- Keep it clean: the chart should stay readable (thin lines, day separators). If 30 days of
  hourly lines is too busy, consider a daily-total representation, but that is secondary to
  making the days actually differ.

Start by reproducing the symptom numerically (per-day solar/demand/SOC spread), confirm
which of the three causes dominate, then fix the variation model and re-measure.
