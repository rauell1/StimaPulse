import { logger } from "@/lib/observability/logger";
import { cacheGet, cacheSet } from "@/lib/cache/redis";
import { serverEnv } from "@/lib/config/env";

/**
 * Google Maps Platform Solar API integration - optional and key-gated.
 *
 * Uses the buildingInsights:findClosest endpoint to get site-specific
 * rooftop solar potential: the building's annual sunshine hours (drives the
 * peak-sun-hours figure), the seasonal shape of production (drives the
 * monthly insolation profile), and the recommended array layout (panel
 * count, usable roof area) that NASA POWER cannot provide.
 *
 * Key gating: the provider is only offered when GOOGLE_SOLAR_API_KEY is
 * configured. NASA POWER remains the always-on fallback. EEA billing
 * accounts (Google terms, 8 July 2025) receive reduced content; the
 * operator declares that with GOOGLE_SOLAR_EEA_RESTRICTED and the UI
 * surfaces a notice. Responses are cached like NASA's.
 *
 * The Solar API does not provide ambient temperature; the lookup action
 * fills that from NASA POWER (or the market default when unreachable).
 */

const GOOGLE_SOLAR_BASE = "https://solar.googleapis.com/v1";
const TIMEOUT_MS = 8_000;
const CACHE_SECONDS = 7 * 24 * 3600;
const MONTH_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

export interface GoogleSolarLookup {
  ok: true;
  /** Annual daily insolation derived from the building's sunshine hours. */
  peakSunHours: number;
  /** Seasonal profile (Jan-Dec) shaped from the building's monthly production. */
  monthlyPeakSunHours: number[];
  /** Recommended array panel count from the best-fit config. */
  panelCount: number;
  /** Usable roof area, m². */
  roofAreaM2: number;
  maxArrayAreaM2: number;
  /** Recommended array's yearly DC production, kWh. */
  annualProductionKwh: number;
  source: string;
  datasetVersion: string;
  eeaRestricted: boolean;
}

export interface GoogleSolarFailure {
  ok: false;
  reason:
    | "not-configured"
    | "out-of-range"
    | "no-building"
    | "bad-response"
    | "unreachable";
}

export type GoogleSolarResult = GoogleSolarLookup | GoogleSolarFailure;

/** Whether the Google provider is offered and whether EEA content is withheld. */
export function solarProviderCapabilities(): {
  googleAvailable: boolean;
  eeaRestricted: boolean;
} {
  const env = serverEnv();
  return {
    googleAvailable: Boolean(env.GOOGLE_SOLAR_API_KEY),
    eeaRestricted: env.GOOGLE_SOLAR_EEA_RESTRICTED,
  };
}

const plausible = (value: unknown, min: number, max: number) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= min &&
  value <= max;

/** Pure parser, unit-tested against a captured payload shape. */
export function parseBuildingInsights(
  payload: unknown,
  eeaRestricted = false,
): GoogleSolarResult {
  const potential = (
    payload as {
      solarPotential?: {
        maxSunshineHoursPerYear?: number;
        maxArrayPanelsCount?: number;
        maxArrayAreaMeters2?: number;
        wholeRoofStats?: { areaMeters2?: number };
        buildingStats?: { areaMeters2?: number };
        solarPanelConfigs?: Array<{ panelsCount?: number }>;
        solarEnergy?: {
          annualKwhEnergyProduction?: number;
          monthlyKwhEnergyProduction?: Record<string, number>;
        };
      };
    }
  )?.solarPotential;
  if (!potential) return { ok: false, reason: "bad-response" };

  const sunshineHours = potential.maxSunshineHoursPerYear;
  if (
    typeof sunshineHours !== "number" ||
    !Number.isFinite(sunshineHours) ||
    sunshineHours < 0 ||
    sunshineHours > 8_760
  ) {
    return { ok: false, reason: "bad-response" };
  }
  const peakSunHours = Math.min(14, sunshineHours / 365);

  // Seasonal shape from the recommended array's monthly production; when
  // content is withheld (EEA) or absent, fall back to a flat profile at the
  // annual figure rather than failing the whole lookup.
  const production = potential.solarEnergy?.monthlyKwhEnergyProduction;
  let monthlyPeakSunHours = new Array<number>(12).fill(peakSunHours);
  if (production) {
    const values = MONTH_KEYS.map((key) => production[key]);
    if (
      values.every((value) => plausible(value, 0, 1_000_000)) &&
      values.some((value) => value > 0)
    ) {
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      monthlyPeakSunHours = values.map((value) =>
        Math.min(14, (peakSunHours * value) / mean),
      );
    }
  }

  const configs = potential.solarPanelConfigs ?? [];
  const panelCount =
    configs[0]?.panelsCount ?? potential.maxArrayPanelsCount ?? 0;
  const roofAreaM2 =
    potential.wholeRoofStats?.areaMeters2 ??
    potential.buildingStats?.areaMeters2 ??
    0;

  return {
    ok: true,
    peakSunHours,
    monthlyPeakSunHours: monthlyPeakSunHours.map((value) =>
      Math.round(value * 100) / 100,
    ),
    panelCount,
    roofAreaM2: Math.round(roofAreaM2 * 10) / 10,
    maxArrayAreaM2: Math.round((potential.maxArrayAreaMeters2 ?? 0) * 10) / 10,
    annualProductionKwh: Math.round(
      potential.solarEnergy?.annualKwhEnergyProduction ?? 0,
    ),
    source: "Google Solar API (buildingInsights)",
    datasetVersion: "google-solar-building-insights-v1",
    eeaRestricted,
  };
}

export async function fetchGoogleBuildingInsights(
  latitude: number,
  longitude: number,
): Promise<GoogleSolarResult> {
  const env = serverEnv();
  if (!env.GOOGLE_SOLAR_API_KEY) return { ok: false, reason: "not-configured" };
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return { ok: false, reason: "out-of-range" };
  }

  const cacheKey = `solar-google:${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const cached = await cacheGet<GoogleSolarResult>(cacheKey);
  if (cached && cached.ok) return cached;

  const url =
    `${GOOGLE_SOLAR_BASE}/buildingInsights:findClosest` +
    `?location.latitude=${latitude.toFixed(4)}&location.longitude=${longitude.toFixed(4)}` +
    `&requiredQuality=HIGH&key=${encodeURIComponent(env.GOOGLE_SOLAR_API_KEY)}`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: CACHE_SECONDS },
    });
    if (response.status === 404) return { ok: false, reason: "no-building" };
    if (!response.ok) {
      logger.warn("google-solar: non-200 response", { status: response.status });
      return { ok: false, reason: "bad-response" };
    }
    const result = parseBuildingInsights(
      await response.json(),
      env.GOOGLE_SOLAR_EEA_RESTRICTED,
    );
    if (result.ok) await cacheSet(cacheKey, result, CACHE_SECONDS);
    return result;
  } catch (error) {
    logger.warn("google-solar: fetch failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, reason: "unreachable" };
  }
}
