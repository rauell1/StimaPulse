/**
 * One colour per energy series, shared by every in-app chart so solar, the
 * battery or the grid look the same wherever they appear. In this order each
 * neighbouring pair stays distinct for colour-blind and full-colour readers in
 * both themes (checked with the dataviz palette validator). Demand is drawn in
 * the text colour, so it needs no slot.
 *
 * Components write the light value into SVG attributes; workspace.css maps
 * each one to its dark value, and globals.css exposes the same pairs as
 * --series-* for charts drawn in CSS. A test keeps the three in step.
 */
export const SERIES_PALETTE = {
  solar: { light: "#eda100", dark: "#c98500" },
  battery: { light: "#1baf7a", dark: "#199e70" },
  grid: { light: "#2a78d6", dark: "#3987e5" },
  generator: { light: "#eb6834", dark: "#d95926" },
  export: { light: "#6250d6", dark: "#9085e9" },
  unserved: { light: "#e34948", dark: "#e66767" },
  curtailed: { light: "#a3a39a", dark: "#6b6c64" },
} as const;

export type EnergySeries = keyof typeof SERIES_PALETTE;

/** Light values, for SVG attributes and server-drawn figures. */
export const SERIES_COLOR = Object.fromEntries(
  Object.entries(SERIES_PALETTE).map(([name, pair]) => [name, pair.light]),
) as { [K in EnergySeries]: (typeof SERIES_PALETTE)[K]["light"] };

/** Demand and other "ink" lines use the text colour (dark in light mode, light in dark mode). */
export const DEMAND_COLOR = "#13241f";
