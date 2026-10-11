import type { EvSession, PreviewInputs } from "../schema";

/**
 * EV charging schedule for the representative day.
 *
 * Corrects V1's convenience assumption that charging lands in solar hours:
 * non-flexible sessions charge at maximum power from arrival until served
 * or the window closes (evening arrivals therefore hit the evening peak,
 * as they do in reality). Flexible sessions shift within their window
 * toward the hours with the greatest expected solar surplus. Energy that
 * cannot fit in a session's window is reported as unserved, never dropped
 * silently.
 */

export interface EvSchedule {
  evKwByHour: number[];
  unservedKwh: number;
}

function sessionHours(session: EvSession): number[] {
  const hours: number[] = [];
  let h = session.arrivalHour;
  // Departure equal to arrival means a full-day window.
  do {
    hours.push(h);
    h = (h + 1) % 24;
  } while (h !== session.departureHour && hours.length < 24);
  return hours;
}

export function scheduleEv(
  ev: PreviewInputs["ev"],
  solarSurplusByHour: number[],
  availableHours?: boolean[],
): EvSchedule {
  const evKwByHour = new Array<number>(24).fill(0);
  const fleetCapKw = ev.chargers.count * ev.chargers.powerKw;
  let unservedKwh = 0;

  // Deterministic order: non-flexible first (they cannot move), then
  // flexible sessions in input order.
  const ordered = [
    ...ev.sessions.filter((s) => !s.flexible),
    ...ev.sessions.filter((s) => s.flexible),
  ];

  for (const session of ordered) {
    const window = sessionHours(session).filter(hour => availableHours?.[hour] !== false);
    const hoursByPreference = session.flexible
      ? [...window].sort(
          (a, b) =>
            solarSurplusByHour[b] - solarSurplusByHour[a] || a - b,
        )
      : window; // chronological from arrival

    let remaining = session.energyKwh;
    for (const h of hoursByPreference) {
      if (remaining <= 0) break;
      const headroom = Math.max(0, fleetCapKw - evKwByHour[h]);
      const powerKw = Math.min(session.maxPowerKw, headroom, remaining);
      if (powerKw <= 0) continue;
      evKwByHour[h] += powerKw;
      remaining -= powerKw; // 1-hour steps: kW ≡ kWh
    }
    unservedKwh += Math.max(0, remaining);
  }

  return { evKwByHour, unservedKwh };
}
