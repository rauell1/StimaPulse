import { mulberry32 } from "./rng";

export type WeatherState = "clear" | "mixed" | "cloudy" | "overcast";

export interface WeatherDay {
  state: WeatherState;
  cloudinessFrac: number;
  factors: number[];
}

function factorsForCloudiness(seed: number, cloudinessFrac: number): number[] {
  const rand = mulberry32(seed);
  const raw = Array.from({ length: 24 }, () => rand());
  return raw.map((_, hour) => {
    const smooth =
      (raw[(hour + 23) % 24] + raw[hour] + raw[(hour + 1) % 24]) / 3;
    const hourlyCloud = cloudinessFrac * (0.55 + 0.9 * smooth);
    return Math.max(0.1, Math.min(1, 1 - hourlyCloud));
  });
}

function weatherState(cloudinessFrac: number): WeatherState {
  if (cloudinessFrac < 0.16) return "clear";
  if (cloudinessFrac < 0.4) return "mixed";
  if (cloudinessFrac < 0.68) return "cloudy";
  return "overcast";
}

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
  // The first draw selects the day's weather state. The configured cloudiness
  // remains the long-run centre, while individual days range from mostly clear
  // to heavily overcast. This is deliberately not renormalized because weather
  // changes the energy available to the system.
  const weatherDraw = rand();
  const dayCloudiness = Math.min(0.95, c * 3 * weatherDraw ** 3);
  return factorsForCloudiness(Math.floor(rand() * 2_147_483_647), dayCloudiness);
}

/**
 * A deterministic sequence of correlated daily weather. Cloud conditions
 * usually persist or move gradually, but occasional fronts create a new state.
 * This produces plausible clear and cloudy spells without claiming to be a
 * site forecast.
 */
export function cloudWeatherCalendar(
  seed: number,
  days: number,
  meanCloudinessFrac: number,
): WeatherDay[] {
  if (days <= 0) return [];
  const mean = Math.max(0, Math.min(0.9, meanCloudinessFrac));
  if (mean === 0) {
    return Array.from({ length: days }, () => ({
      state: "clear" as const,
      cloudinessFrac: 0,
      factors: new Array(24).fill(1),
    }));
  }

  const rand = mulberry32(seed);
  let cloudiness = Math.max(0, Math.min(0.95, mean + (rand() - 0.5) * 0.8));
  return Array.from({ length: days }, (_, dayIndex) => {
    if (dayIndex > 0) {
      const incoming = Math.max(0, Math.min(0.95, mean + (rand() - 0.5) * 1.7));
      const persistence = rand() < 0.68 ? 0.82 : 0.05;
      cloudiness = Math.max(
        0,
        Math.min(0.95, persistence * cloudiness + (1 - persistence) * incoming),
      );
    }
    const profileSeed = Math.floor(rand() * 2_147_483_647);
    return {
      state: weatherState(cloudiness),
      cloudinessFrac: cloudiness,
      factors: factorsForCloudiness(profileSeed, cloudiness),
    };
  });
}
