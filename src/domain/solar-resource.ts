/**
 * Per-market monthly solar resource, used to build the seasonal profile in
 * the simulation inputs.
 *
 * `monthlyPeakSunHours` is plane-of-array daily insolation (kWh/m²/day) per
 * calendar month - the seasonal analogue of the single `peakSunHours` the
 * engine consumes for a representative day. These values are APPROXIMATE
 * PVGIS-style baselines (v1) that capture the shape that matters: tropical
 * markets are flat year-round, European markets collapse in winter, Japan
 * dips in the June-July rainy season. They are the code-side default; the
 * versioned `regional_presets` rows carry the same data for authoritative
 * reference, and user-entered values always win.
 *
 * `tiltDeg` is the assumed plane tilt behind the monthly values (fixed-tilt
 * default for the market). Snow loss is modeled separately as a winter
 * derate on top of the monthly insolation.
 */

export interface MarketSolarResource {
  /** Plane-of-array insolation per month (kWh/m²/day), Jan-Dec. */
  monthlyPeakSunHours: number[];
  /** Average daytime ambient temperature per month (°C), Jan-Dec. */
  monthlyAmbientTempC: number[];
  /** Assumed fixed-tilt plane angle behind the monthly values. */
  tiltDeg: number;
  /** Months (1-12) where a snow-cover derate applies. */
  snowMonths: number[];
  /** AC/DC output fraction lost to snow cover during `snowMonths`. */
  snowLossFrac: number;
}

export const SOLAR_RESOURCE_VERSION = "StimaPulse-solar-v1";

export type SolarProvenanceKind =
  | "measured"
  | "market-default"
  | "user-input"
  | "legacy";

export interface SolarProvenance {
  kind: SolarProvenanceKind;
  label: string;
  detail: string;
}

/**
 * Classifies a solar-resource source string for provenance badges.
 *
 * - measured: measured climatology for the site (NASA POWER, future Google
 *   Solar API / PVGIS) - the engine's data, not an assumption.
 * - market-default: the reviewed synthetic monthly baseline per market
 *   (StimaPulse-solar-v1) used when no site measurement is attached.
 * - user-input: values the user entered by hand.
 * - legacy: runs whose inputs predate provenance recording.
 */
export function solarProvenance(source: string | undefined): SolarProvenance {
  const value = source?.toLowerCase() ?? "";
  if (/nasa power|solar api|pvgis|measured/.test(value)) {
    return {
      kind: "measured",
      label: "Measured climatology",
      detail: source ?? "Measured site data",
    };
  }
  if (/stimapulse-solar/.test(value)) {
    return {
      kind: "market-default",
      label: "Market default",
      detail:
        "Synthetic monthly baseline from the reviewed market data - not site measurements.",
    };
  }
  if (/user-input|draft/.test(value)) {
    return {
      kind: "user-input",
      label: "Custom values",
      detail: "Solar resource values entered by hand.",
    };
  }
  return {
    kind: "legacy",
    label: "Legacy / unknown",
    detail: source ? `Unclassified source: ${source}` : "No solar source recorded on this run.",
  };
}

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const MARKET_SOLAR_RESOURCE: Record<string, MarketSolarResource> = {
  KE: {
    monthlyPeakSunHours: [5.32, 6.07, 5.96, 5.02, 4.32, 3.73, 3.47, 4.39, 5.2, 5.15, 4.71, 5.54],
    monthlyAmbientTempC: [19, 21, 21, 20, 19, 18, 17, 18, 19, 20, 19, 19],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  NG: {
    monthlyPeakSunHours: [5.81, 5.82, 5.4, 5.2, 4.58, 4.21, 3.77, 3.49, 4.22, 4.97, 5.9, 5.95],
    monthlyAmbientTempC: [27, 29, 30, 30, 27, 25, 24, 24, 24, 25, 27, 27],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  ZA: {
    monthlyPeakSunHours: [5.93, 6.37, 5.64, 5.19, 4.72, 5.32, 5.43, 5.58, 6.0, 6.17, 5.49, 5.8],
    monthlyAmbientTempC: [22, 24, 23, 18, 15, 14, 9, 15, 19, 21, 21, 23],
    tiltDeg: 25,
    snowMonths: [],
    snowLossFrac: 0,
  },
  GH: {
    monthlyPeakSunHours: [5.7, 5.69, 5.63, 5.29, 5.11, 4.1, 4.33, 4.52, 4.65, 4.92, 5.24, 5.45],
    monthlyAmbientTempC: [28, 29, 29, 29, 28, 26, 26, 25, 26, 27, 28, 28],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  RW: {
    monthlyPeakSunHours: [4.33, 4.71, 4.34, 4.1, 4.55, 4.6, 5.72, 5.26, 4.48, 4.08, 4.11, 4.54],
    monthlyAmbientTempC: [21, 23, 21, 20, 20, 20, 22, 21, 20, 21, 20, 20],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  UG: {
    monthlyPeakSunHours: [5.44, 5.34, 4.87, 4.9, 4.22, 4.03, 3.87, 4.24, 4.52, 4.65, 4.73, 4.47],
    monthlyAmbientTempC: [22, 23, 22, 22, 22, 20, 20, 21, 21, 21, 21, 21],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  TZ: {
    monthlyPeakSunHours: [5.41, 5.84, 5.74, 5.32, 5.75, 5.8, 6.16, 6.42, 6.84, 6.14, 5.84, 5.71],
    monthlyAmbientTempC: [23, 25, 24, 21, 21, 20, 20, 21, 22, 23, 24, 25],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  EG: {
    monthlyPeakSunHours: [4.28, 4.85, 5.89, 6.38, 6.54, 6.66, 6.66, 6.48, 6.26, 5.74, 4.78, 4.49],
    monthlyAmbientTempC: [13, 15, 17, 21, 25, 29, 27, 29, 27, 23, 20, 14],
    tiltDeg: 25,
    snowMonths: [],
    snowLossFrac: 0,
  },
  DE: {
    monthlyPeakSunHours: [0.87, 2.81, 2.5, 5.05, 2.96, 4.49, 5.78, 5.35, 4.31, 2.27, 2.33, 0.89],
    monthlyAmbientTempC: [1, 4, 1, 13, 11, 16, 22, 23, 16, 10, 5, 3],
    tiltDeg: 35,
    snowMonths: [12, 1, 2],
    snowLossFrac: 0.08,
  },
  GB: {
    monthlyPeakSunHours: [1.4, 1.93, 3.6, 4.24, 4.18, 5.06, 4.25, 3.79, 3.6, 2.1, 1.71, 1.12],
    monthlyAmbientTempC: [6, 6, 7, 10, 13, 15, 18, 16, 16, 12, 8, 7],
    tiltDeg: 35,
    snowMonths: [12, 1, 2],
    snowLossFrac: 0.05,
  },
  ES: {
    monthlyPeakSunHours: [2.9, 3.95, 5.41, 4.89, 6.01, 6.52, 6.83, 6.37, 5.62, 4.3, 3.96, 3.81],
    monthlyAmbientTempC: [6, 5, 11, 12, 18, 24, 25, 28, 22, 14, 8, 4],
    tiltDeg: 30,
    snowMonths: [],
    snowLossFrac: 0,
  },
  JP: {
    monthlyPeakSunHours: [4.12, 3.77, 4.3, 4.94, 4.32, 3.67, 4.26, 4.97, 3.78, 2.93, 3.66, 3.84],
    monthlyAmbientTempC: [5, 4, 9, 13, 18, 20, 25, 27, 24, 19, 12, 6],
    tiltDeg: 30,
    snowMonths: [12, 1, 2],
    snowLossFrac: 0.05,
  },
};

/** Code-side default for an unknown market (mirrors SUPPORTED_MARKETS[0]). */
const FALLBACK = MARKET_SOLAR_RESOURCE.KE;

export function solarResourceFor(countryCode: string): MarketSolarResource {
  return MARKET_SOLAR_RESOURCE[countryCode] ?? FALLBACK;
}

/**
 * Fetches dynamic, site-specific hourly TMY data and simulates physical PV 
 * performance using the Python pvlib microservice.
 */
export async function simulateSolarResource(
  lat: number,
  lon: number,
  capacityKw: number,
  tilt: number = 20,
  azimuth: number = 180
): Promise<MarketSolarResource> {
  const url = process.env.SCIENTIFIC_MODELS_URL || "http://localhost:8000";
  const res = await fetch(`${url}/api/v1/simulate_yield`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      latitude: lat,
      longitude: lon,
      capacity_kw: capacityKw,
      tilt,
      azimuth,
    }),
  });

  if (!res.ok) {
    throw new Error(`pvlib microservice failed: ${res.statusText}`);
  }

  const data = await res.json();
  if (data.status !== "success") {
    throw new Error(`pvlib simulation error: ${data.message}`);
  }

  const monthlyYieldKwh: number[] = data.results.monthly_energy_kwh;
  
  // Convert monthly total yield (kWh) into average daily Peak Sun Hours (kWh/m2/day)
  // Peak Sun Hours = (Monthly Yield / System Capacity) / Days in Month
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const monthlyPeakSunHours = monthlyYieldKwh.map((yieldKwh, i) => {
    return Number(((yieldKwh / capacityKw) / daysInMonth[i]).toFixed(2));
  });

  // Use a tropical baseline for temperature temporarily until we extract it from TMY
  const fallbackTemp = MARKET_SOLAR_RESOURCE.KE.monthlyAmbientTempC;

  return {
    monthlyPeakSunHours,
    monthlyAmbientTempC: fallbackTemp,
    tiltDeg: tilt,
    snowMonths: [],
    snowLossFrac: 0,
  };
}
