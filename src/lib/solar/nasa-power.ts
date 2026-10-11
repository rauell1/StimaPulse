import { logger } from "@/lib/observability/logger";
import { cacheGet, cacheSet } from "@/lib/cache/redis";

/**
 * NASA POWER climatology integration (port of V1's nasa-power-api.ts).
 *
 * Fetches long-term average all-sky surface shortwave irradiance
 * (kWh/m²/day) and 2 m air temperature for a coordinate - the modelled
 * seasonal profile the engine consumes (monthly insolation and ambient
 * temperature, plus the annual-average "peak sun hours" figure). Responses
 * are cached by the framework fetch cache for a week (climatology changes
 * on NASA's release cadence, not daily). Failures return a typed error so
 * the UI can degrade to the user's manual value with a visible notice -
 * never a silently invented number.
 */

const NASA_POWER_BASE =
  "https://power.larc.nasa.gov/api/temporal/climatology/point";
const INSOLATION_PARAMETER = "ALLSKY_SFC_SW_DWN";
const TEMPERATURE_PARAMETER = "T2M";
const TIMEOUT_MS = 8_000;
const CACHE_SECONDS = 7 * 24 * 3600;
const MONTH_KEYS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;

export interface SolarResourceLookup {
  ok: true;
  /** Annual-average daily insolation, kWh/m²/day. */
  peakSunHours: number;
  /** Modelled monthly horizontal insolation, kWh/m²/day, Jan-Dec. */
  monthlyPeakSunHours: number[];
  /** Modelled monthly mean 2 m air temperature, °C, Jan-Dec. */
  monthlyAmbientTempC: number[];
  source: string;
  datasetVersion: string;
  irradianceBasis: "horizontal";
}

export interface SolarResourceFailure {
  ok: false;
  reason: "unreachable" | "bad-response" | "out-of-range";
}

export type SolarResourceResult = SolarResourceLookup | SolarResourceFailure;

/** Pure parser, unit-tested against a captured payload shape. */
export function parseClimatologyResponse(
  payload: unknown,
): SolarResourceResult {
  const parameters = (
    payload as {
      properties?: { parameter?: Record<string, Record<string, number>> };
    }
  )?.properties?.parameter;
  if (!parameters) return { ok: false, reason: "bad-response" };

  const insolation = parameters[INSOLATION_PARAMETER];
  const temperature = parameters[TEMPERATURE_PARAMETER];
  if (!insolation || !temperature) return { ok: false, reason: "bad-response" };

  const annual = insolation.ANN;
  if (typeof annual !== "number" || !Number.isFinite(annual) || annual < 0) {
    return { ok: false, reason: "bad-response" };
  }
  // NASA uses large negative fill values for missing cells.
  if (annual > 14) return { ok: false, reason: "bad-response" };

  const monthlyInPlane = MONTH_KEYS.map((key) => insolation[key]);
  const monthlyTemp = MONTH_KEYS.map((key) => temperature[key]);
  const plausible = (value: unknown, min: number, max: number) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max;
  // A modelled seasonal profile must be complete: any month missing or a
  // fill value makes the whole lookup unusable rather than silently partial.
  if (
    !monthlyInPlane.every((value) => plausible(value, 0, 14)) ||
    !monthlyTemp.every((value) => plausible(value, -50, 50))
  ) {
    return { ok: false, reason: "bad-response" };
  }

  return {
    ok: true,
    peakSunHours: annual,
    monthlyPeakSunHours: monthlyInPlane as number[],
    monthlyAmbientTempC: monthlyTemp as number[],
    source: `NASA POWER climatology (${INSOLATION_PARAMETER}, ${TEMPERATURE_PARAMETER})`,
    datasetVersion: `nasa-power-climatology-${INSOLATION_PARAMETER}-${TEMPERATURE_PARAMETER}`,
    irradianceBasis: "horizontal",
  };
}

export async function fetchSolarResource(
  latitude: number,
  longitude: number,
): Promise<SolarResourceResult> {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return { ok: false, reason: "out-of-range" };
  }

  const cacheKey = `solar-resource:${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const cached = await cacheGet<SolarResourceResult>(cacheKey);
  if (cached && cached.ok) {
    return cached;
  }

  const url =
    `${NASA_POWER_BASE}?parameters=${INSOLATION_PARAMETER},${TEMPERATURE_PARAMETER}&community=RE` +
    `&latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}&format=JSON`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: CACHE_SECONDS },
    });
    if (!response.ok) {
      logger.warn("nasa-power: non-200 response", { status: response.status });
      return { ok: false, reason: "bad-response" };
    }
    const result = parseClimatologyResponse(await response.json());
    if (result.ok) {
      await cacheSet(cacheKey, result, CACHE_SECONDS);
    }
    return result;
  } catch (error) {
    logger.warn("nasa-power: fetch failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, reason: "unreachable" };
  }
}
