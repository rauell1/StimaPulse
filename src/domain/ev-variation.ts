import { mulberry32 } from "./rng";
import type { EvSession } from "./schema";

/**
 * Seeded day-to-day variation of EV charging sessions: real drivers do not
 * plug in at the same minute or need the same charge every day. Arrival and
 * departure hours shift and per-session energy varies, driven by a
 * mulberry32 PRNG (no Math.random), so a saved run reproduces exactly and a
 * new seed is a new day. `variabilityFrac` of 0 returns the sessions
 * unchanged.
 *
 * Windows are kept same-day and valid (arrival < departure, both in
 * [0, 23]); if a shifted arrival leaves too little window for the energy,
 * the engine honestly reports the shortfall as unserved EV demand.
 */
const clamp = (value: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, value));

export function variedEvSessions(
  sessions: EvSession[],
  seed: number,
  variabilityFrac: number,
): EvSession[] {
  const v = Math.max(0, variabilityFrac);
  if (v === 0 || sessions.length === 0) return sessions;

  const rand = mulberry32(seed);
  return sessions.map((session) => {
    const baseWindow =
      ((session.departureHour - session.arrivalHour + 24) % 24) || 24;
    const arrivalShift = Math.round(v * 4 * (2 * rand() - 1));
    const windowShift = Math.round(v * 2 * (2 * rand() - 1));
    const arrivalHour = clamp(session.arrivalHour + arrivalShift, 0, 22);
    const departureHour = clamp(
      arrivalHour + Math.max(1, baseWindow + windowShift),
      arrivalHour + 1,
      23,
    );
    const energyKwh = Math.max(
      0.1,
      session.energyKwh * (1 + v * (2 * rand() - 1)),
    );
    return { ...session, arrivalHour, departureHour, energyKwh };
  });
}
