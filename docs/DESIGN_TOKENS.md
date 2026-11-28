# Design tokens and styling rules

## Palette

The palette comes from the canonical S pulse logo: forest green `#275d4a`
(`--moss`) on a warm cream page (`--paper`), with the wordmark colour
`#13241f` as body text (`--ink`), a sage wash (`--soft`) for highlighted
panels and a light sage (`--acid`) for accents on dark forest blocks
(`--panel`). Keep screens calm: one primary action per section, generous
spacing, and sage panels rather than borders to group related content.

StimaPulse styles live in stylesheets, not in `style` attributes. Every
stylesheet uses the tokens defined in the `:root` block of
`src/app/globals.css`, so the public site, the workspace, admin pages and
proposals stay visually consistent.

## Tokens

| Group | Tokens | Use |
| --- | --- | --- |
| Brand and neutrals | `--ink`, `--muted`, `--line`, `--line-strong`, `--line-input`, `--paper`, `--surface`, `--surface-muted`, `--soft`, `--acid`, `--acid-deep`, `--moss`, `--moss-tint`, `--moss-ring` | Text, borders, page and card backgrounds, brand accents |
| On ink surfaces | `--on-ink`, `--on-ink-soft`, `--on-ink-muted`, `--on-ink-line`, `--on-ink-wash` | Text and dividers on dark (`--ink`) panels |
| Status | `--success`, `--warning`, `--danger`, `--info` and their `-surface` tints; `--danger-line`, `--danger-wash` | Status text, badges and notices |
| Type | `--text-3xs` (11px) to `--text-6xl` (32px), plus `--text-lead` (17px) | Every `font-size`, including inside the `font` shorthand. `--text-3xs` is only for uppercase, letter-spaced labels; readable text starts at `--text-2xs` (12px) |
| Spacing | `--space-1` (4px) to `--space-16` (64px) | Padding, margins and gaps in new rules |
| Radii | `--radius-xs` (4px), `--radius-sm` (8px), `--radius-md` (12px), `--radius-lg` (16px), `--radius-xl` (20px), `--radius-pill` | Corner rounding |

| Roles that hold in both themes | `--panel` (dark green blocks, active states, dark buttons), `--moss-fill` (moss behind white text), `--on-acid` (text on lime) | Use these instead of `--ink` as a background, `--moss` behind white text, or `--ink` on lime |

`--fg`, `--wash` and `--lime` are aliases kept for older rules; prefer `--ink`,
`--soft` and `--acid` in new code.

Charts share one series palette in `src/domain/chart-palette.ts` (solar,
battery, grid, generator, export, unserved, curtailed), exposed to CSS as
`--series-*`. Demand is drawn in the text colour. The order keeps every
neighbouring pair distinct for colour-blind readers in both themes; check any
change with a palette validator before shipping it. Legend text stays in the
text colours; only the swatch carries the series colour. Chart text is sized in
viewBox units, so `workspace.css` steps label sizes up on tablets and phones to
keep them at about 10-12px. Status colours (good, warning, danger) are not
series colours.

## Dark mode

Pages follow the device's light or dark setting. `globals.css` defines the
light token values in `:root` and the dark values in a
`@media screen and (prefers-color-scheme:dark)` block, so printing always uses
the light values.

- Use tokens for every colour. A literal colour must be written as
  `light-dark(<light>, <dark>)`; the build turns this into variables that work
  in older browsers too.
- Text on lime and anything on `--panel` must stay readable in both themes:
  use `--on-acid` and the `--on-ink` set there, not `--ink`.
- `.theme-light` keeps a subtree in light colours (the lime closing section on
  the home page). It repeats the light token values; a test keeps them equal
  to `:root`.
- Chart colours set as SVG attributes get their dark counterparts from the
  attribute rules at the end of `workspace.css`. Add a rule there when a chart
  introduces a new colour.
- The header logo keeps its brand colour in both themes.

## Fonts

`src/app/layout.tsx` self-hosts the fonts with `next/font`, so no request goes
to Google from the browser and `font-src 'self'` still holds.

- `--font-body` is Inter, the same face as the OG and share images.
- `--font-display` is Plus Jakarta Sans, used for headings.
- `--font-serif` is Georgia (with system serif fallbacks). It is an accent
  only: the italic word in a headline and large headline figures. Never use it
  for body text, labels or form fields.

## Rules

- Write styles in a stylesheet: a component's `*.module.css`, `workspace.css`
  for workspace-wide patterns, or `admin/admin.css` for admin pages.
- Do not use the `style` prop. ESLint enforces this with
  `react/forbid-dom-props` and `react/forbid-component-props`.
- For values computed at runtime, use SVG geometry attributes (`height`,
  `width`, `y`, `stroke-dasharray`, `fill`), `<progress>` or `<meter>`. CSS
  overrides SVG presentation attributes, so do not also set those properties
  in a stylesheet rule for the same element.
- Do not reference variables that are not defined in `globals.css`; an
  undefined variable silently falls back and drifts off-brand.

## Shared components

Repeated markup lives in small components that render the classes above, so
pages stay consistent without copying it:

- `workspace/admin/admin-ui.tsx`: `AdminPill` (status and plan labels),
  `AdminStats` (headline count tiles) and `AdminKpi` (labelled figures).
- `features/water/components/borehole-ui.tsx`: `Section` (titled card) and
  `Kv` (label and value), used by every borehole tab.
- `admin/catalog/catalog-fields.tsx`: one field grid per catalog product,
  shared by the add form and the row editor.
- `features/decision-platform/components/record-details.tsx`: `StatusBadge`
  and `RecordDetails` for the record lists on the quotes and costs page.

## Remaining inline styles

These are deliberate and carry an ESLint exception with the reason:

- `src/app/og/[[...path]]/route.tsx`: Open Graph images render through Satori,
  which only reads inline styles.
- `src/app/global-error.tsx`: renders when the root layout and its stylesheet
  failed to load.
- `src/features/workspace/components/proposal-document.tsx`: each
  organization's brand colour (customer proposals keep the customer's
  branding) and table widths taken from the saved document model, set as CSS
  custom properties.

The Content Security Policy in `src/lib/security/csp.ts` still allows
`'unsafe-inline'` for styles. Removing it also needs the proposal values above
to move to a nonce-bearing `<style>` element. `next/image` also renders an
inline `style` on every `<img>` (`color:transparent`, plus layout styles with
`fill` or a blur placeholder), so images need a replacement or a policy
decision before that change.
