import { logger } from "@/lib/observability/logger";
import { cacheGet, cacheSet } from "@/lib/cache/redis";

/**
 * NASA POWER climatology integration (port of V1's nasa-power-api.ts).
 *
 * Fetches long-term average all-sky surface shortwave irradiance
 * (kWh/m²/day) for a coordinate - exactly the "peak sun hours" input the
 * engine needs. Responses are cached by the framework fetch cache for a
 * week (climatology changes on NASA's release cadence, not daily).
 * Failures return a typed error so the UI can degrade to the user's manual
 * value with a visible notice - never a silently invented number.
 */

const NASA_POWER_BASE =
  "https://power.larc.nasa.gov/api/temporal/climatology/point";
const PARAMETER = "ALLSKY_SFC_SW_DWN";
const TIMEOUT_MS = 8_000;
const CACHE_SECONDS = 7 * 24 * 3600;

export interface SolarResourceLookup {
  ok: true;
  /** Annual-average daily insolation, kWh/m²/day. */
  peakSunHours: number;
  monthly: Record<string, number>;
  source: string;
  datasetVersion: string;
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
  const parameter = (
    payload as {
      properties?: { parameter?: Record<string, Record<string, number>> };
    }
  )?.properties?.parameter?.[PARAMETER];
  if (!parameter) return { ok: false, reason: "bad-response" };

  const annual = parameter.ANN;
  if (typeof annual !== "number" || !Number.isFinite(annual) || annual < 0) {
    return { ok: false, reason: "bad-response" };
  }
  // NASA uses large negative fill values for missing cells.
  if (annual > 14) return { ok: false, reason: "bad-response" };

  const monthly: Record<string, number> = {};
  for (const [month, value] of Object.entries(parameter)) {
    if (month !== "ANN" && typeof value === "number" && value >= 0) {
      monthly[month] = value;
    }
  }
  return {
    ok: true,
    peakSunHours: annual,
    monthly,
    source: "NASA POWER climatology (ALLSKY_SFC_SW_DWN)",
    datasetVersion: `nasa-power-climatology-${PARAMETER}`,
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
    `${NASA_POWER_BASE}?parameters=${PARAMETER}&community=RE` +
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
