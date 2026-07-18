import { mulberry32 } from "./rng";

/**
 * Seeded hourly clear-sky factors in [0.1, 1] modeling day-to-day cloud
 * cover. 1 = full clear-sky output, lower = clouds cutting irradiance.
 *
 * Deterministic for a given seed (no Math.random), so a saved run
 * reproduces exactly and a new seed is a new, plausible sky. Values are
 * smoothed across neighbouring hours so cloud events persist for a few
 * hours rather than flickering. `cloudinessFrac` of 0 returns a clear day
 * (all 1s), leaving the engine's clear-sky model unchanged.
 *
 * Unlike load, the daily solar total is NOT renormalized: a cloudy day
 * genuinely produces less energy, which is the point.
 */
export function cloudFactorProfile(
  seed: number,
  cloudinessFrac: number,
): number[] {
  const c = Math.max(0, cloudinessFrac);
  if (c === 0) return new Array(24).fill(1);

  const rand = mulberry32(seed);
  const raw = Array.from({ length: 24 }, () => rand());
  return raw.map((_, h) => {
    // Three-hour moving average (wrapping) gives temporal correlation.
    const smooth = (raw[(h + 23) % 24] + raw[h] + raw[(h + 1) % 24]) / 3;
    return Math.max(0.1, Math.min(1, 1 - c * smooth));
  });
}
