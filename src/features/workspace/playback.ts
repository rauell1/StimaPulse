import type { HourFlow } from "@/domain/schema";

/**
 * Playback smoothing for the simulation cockpit.
 *
 * The engine computes a 24-step hourly model. Playback and the scrubber run
 * at a finer tick rate and INTERPOLATE the hourly points for smooth motion;
 * no intermediate physics is computed, and daily totals and stored runs stay
 * hourly. This module is display-only.
 */

export const TICKS_PER_DAY = 420;
export const FRAME_MS = 40; // ~25 fps; a day plays in TICKS_PER_DAY*FRAME_MS/speed ms

/** Fractional clock hour in [0, 24) for a playback tick. */
export function tickToClock(tick: number): number {
  return (tick / TICKS_PER_DAY) * 24;
}

/** Nearest tick to a whole clock hour (for chart clicks and the scrubber). */
export function hourToTick(hour: number): number {
  return Math.round((hour / 24) * TICKS_PER_DAY);
}

/** Clock label "HH:MM" for a fractional hour in [0, 24). */
export function formatClock(t: number): string {
  const total = Math.round(t * 60);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Linear interpolation of the hourly flow at fractional hour `t` in [0, 24).
 * Numeric flows blend between the two bracketing hours (wrapping at midnight);
 * the tariff price is a stepped tier (not interpolated); `hour` reports the
 * containing clock hour.
 */
export function interpolatedFlow(hours: HourFlow[], t: number): HourFlow {
  const h0 = Math.floor(t) % 24;
  const h1 = (h0 + 1) % 24;
  const frac = t - Math.floor(t);
  const a = hours[h0];
  const b = hours[h1];
  const mix = (x: number, y: number) => x + (y - x) * frac;
  return {
    hour: h0,
    solarAcKw: mix(a.solarAcKw, b.solarAcKw),
    loadKw: mix(a.loadKw, b.loadKw),
    evKw: mix(a.evKw, b.evKw),
    batteryKw: mix(a.batteryKw, b.batteryKw),
    socFrac: mix(a.socFrac, b.socFrac),
    gridImportKw: mix(a.gridImportKw, b.gridImportKw),
    gridExportKw: mix(a.gridExportKw, b.gridExportKw),
    generatorKw: mix(a.generatorKw, b.generatorKw),
    curtailedKw: mix(a.curtailedKw, b.curtailedKw),
    unservedKw: mix(a.unservedKw, b.unservedKw),
    priceMinorPerKwh: a.priceMinorPerKwh,
  };
}
