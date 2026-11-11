/**
 * Per-market monthly solar resource, used to build the seasonal profile in
 * the simulation inputs.
 *
 * `monthlyPeakSunHours` is plane-of-array daily insolation (kWh/m²/day) per
 * calendar month - the seasonal analogue of the single `peakSunHours` the
 * engine consumes for a representative day. Values (v2) are taken from the
 * EU JRC PVGIS 5.3 PVcalc service (H(i)_d, monthly average daily irradiation
 * on the panel plane) for each market's reference city, with panels at
 * `tiltDeg` facing the equator, retrieved 2026-11-11 from
 * https://re.jrc.ec.europa.eu/api/v5_3/PVcalc. `monthlyAmbientTempC` is the
 * mean 07:00 to 18:00 local air temperature of the PVGIS typical
 * meteorological year (tmy endpoint) for the same point. These are
 * city-level references, not site data: a confirmed site location and the
 * hourly study replace them. The versioned `regional_presets` rows carry the
 * same data, and user-entered values always win.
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

export const SOLAR_RESOURCE_VERSION = "StimaPulse-solar-v2";

export type SolarProvenanceKind =
  | "measured"
  | "modelled"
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
 *   (StimaPulse-solar-v2, PVGIS city references) used when no site measurement is attached.
 * - user-input: values the user entered by hand.
 * - legacy: runs whose inputs predate provenance recording.
 */
export function solarProvenance(source: string | undefined): SolarProvenance {
  const value = source?.toLowerCase() ?? "";
  if (/nasa power|solar api|pvgis/.test(value)) return { kind:"modelled",label:"Location-based estimate",detail:source ?? "Modelled weather data" };
  if (/measured/.test(value)) {
    return {
      kind: "measured",
      label: "Site measurements",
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
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Nairobi (-1.2921, 36.8219), 15 degrees facing north.
    monthlyPeakSunHours: [5.84, 6.36, 6.47, 5.82, 4.93, 4.32, 4.06, 4.28, 5.19, 5.53, 5.11, 5.37],
    monthlyAmbientTempC: [21.4, 23.7, 23.6, 21.7, 21.4, 19.5, 18.7, 20.0, 21.6, 22.4, 20.8, 21.9],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  NG: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Lagos (6.5244, 3.3792), 15 degrees facing south.
    monthlyPeakSunHours: [6.29, 6.23, 5.73, 5.5, 4.74, 3.78, 3.67, 4.2, 4.25, 5.15, 5.88, 6.23],
    monthlyAmbientTempC: [29.1, 29.1, 29.5, 28.7, 27.3, 26.4, 25.7, 25.3, 26.0, 26.7, 27.9, 28.4],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  ZA: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Johannesburg (-26.2041, 28.0473), 25 degrees facing north.
    monthlyPeakSunHours: [5.82, 5.99, 5.75, 5.57, 5.91, 5.75, 6.09, 6.55, 7.03, 6.63, 6.3, 5.98],
    monthlyAmbientTempC: [21.0, 20.9, 23.3, 19.2, 16.0, 12.2, 15.0, 16.9, 20.7, 20.9, 23.0, 22.4],
    tiltDeg: 25,
    snowMonths: [],
    snowLossFrac: 0,
  },
  GH: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Accra (5.6037, -0.187), 15 degrees facing south.
    monthlyPeakSunHours: [6.59, 6.58, 6.2, 5.92, 5.2, 4.44, 4.61, 4.91, 5.41, 6.2, 6.47, 6.46],
    monthlyAmbientTempC: [29.9, 31.1, 30.7, 30.6, 30.2, 27.6, 26.9, 26.5, 27.5, 28.6, 29.5, 29.6],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  RW: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Kigali (-1.9441, 30.0619), 15 degrees facing north.
    monthlyPeakSunHours: [4.78, 5.06, 5.2, 5.12, 5.16, 5.74, 6.36, 5.87, 5.4, 4.94, 4.46, 4.49],
    monthlyAmbientTempC: [23.3, 25.3, 23.7, 21.5, 22.8, 22.8, 24.1, 23.6, 22.9, 23.1, 22.9, 22.9],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  UG: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Kampala (0.3476, 32.5825), 15 degrees facing south.
    monthlyPeakSunHours: [6.13, 6.2, 5.72, 5.07, 4.5, 4.3, 4.48, 4.63, 5.02, 5.29, 5.3, 5.62],
    monthlyAmbientTempC: [23.2, 24.4, 22.5, 22.5, 22.6, 21.6, 21.5, 21.9, 22.5, 22.4, 22.3, 22.2],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  TZ: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Dar es Salaam (-6.7924, 39.2083), 15 degrees facing north.
    monthlyPeakSunHours: [5.79, 6.2, 5.85, 4.87, 4.87, 5.29, 5.41, 5.66, 6.1, 6.29, 5.98, 5.83],
    monthlyAmbientTempC: [28.7, 28.9, 28.3, 27.4, 26.4, 26.3, 25.5, 25.7, 26.4, 27.4, 28.1, 28.3],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  EG: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Cairo (30.0444, 31.2357), 25 degrees facing south.
    monthlyPeakSunHours: [5.03, 5.69, 6.65, 7.17, 7.3, 7.53, 7.57, 7.55, 7.24, 6.42, 5.59, 4.99],
    monthlyAmbientTempC: [15.0, 17.1, 19.9, 24.0, 28.7, 32.2, 30.5, 32.3, 29.7, 25.9, 22.3, 16.6],
    tiltDeg: 25,
    snowMonths: [],
    snowLossFrac: 0,
  },
  DE: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Berlin (52.52, 13.405), 35 degrees facing south.
    monthlyPeakSunHours: [1.19, 2.25, 3.46, 4.98, 5.38, 5.73, 5.44, 5.05, 4.3, 2.75, 1.51, 1.04],
    monthlyAmbientTempC: [1.1, 5.3, 2.7, 15.3, 12.8, 17.5, 24.0, 25.0, 17.9, 11.1, 5.6, 3.1],
    tiltDeg: 35,
    snowMonths: [12, 1, 2],
    snowLossFrac: 0.08,
  },
  GB: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), London (51.5074, -0.1278), 35 degrees facing south.
    monthlyPeakSunHours: [1.53, 2.24, 3.33, 4.7, 4.82, 5.2, 5.12, 4.54, 3.96, 2.68, 1.9, 1.37],
    monthlyAmbientTempC: [6.2, 7.2, 8.6, 11.6, 14.6, 17.4, 19.6, 18.2, 17.5, 13.8, 8.4, 7.4],
    tiltDeg: 35,
    snowMonths: [12, 1, 2],
    snowLossFrac: 0.05,
  },
  ES: {
    // PVGIS 5.3 PVGIS-SARAH3 (2005 to 2023), Madrid (40.4168, -3.7038), 30 degrees facing south.
    monthlyPeakSunHours: [3.97, 4.77, 5.48, 6.1, 6.65, 7.17, 7.72, 7.41, 6.42, 5.09, 3.94, 3.73],
    monthlyAmbientTempC: [7.1, 6.2, 12.2, 13.3, 19.3, 26.0, 26.0, 29.2, 23.1, 15.4, 9.0, 5.5],
    tiltDeg: 30,
    snowMonths: [],
    snowLossFrac: 0,
  },
  JP: {
    // PVGIS 5.3 PVGIS-ERA5 (2005 to 2023), Tokyo (35.6762, 139.6503), 30 degrees facing south.
    monthlyPeakSunHours: [4.3, 4.5, 4.8, 5.06, 5.05, 4.31, 4.5, 5.03, 4.22, 3.72, 3.65, 3.85],
    monthlyAmbientTempC: [6.9, 4.6, 10.1, 14.6, 20.1, 21.6, 26.4, 28.8, 25.0, 19.7, 13.2, 7.4],
    tiltDeg: 30,
    snowMonths: [12, 1, 2],
    snowLossFrac: 0.05,
  },
};

/**
 * The v1 approximate defaults, kept only to recognise drafts that still carry
 * an unedited v1 default so they can move to the PVGIS-verified v2 profile.
 */
export const SOLAR_RESOURCE_V1_DEFAULTS: Record<string, { monthlyPeakSunHours: number[]; monthlyAmbientTempC: number[] }> = {
  KE: { monthlyPeakSunHours: [5.32, 6.07, 5.96, 5.02, 4.32, 3.73, 3.47, 4.39, 5.2, 5.15, 4.71, 5.54], monthlyAmbientTempC: [19, 21, 21, 20, 19, 18, 17, 18, 19, 20, 19, 19] },
  NG: { monthlyPeakSunHours: [5.81, 5.82, 5.4, 5.2, 4.58, 4.21, 3.77, 3.49, 4.22, 4.97, 5.9, 5.95], monthlyAmbientTempC: [27, 29, 30, 30, 27, 25, 24, 24, 24, 25, 27, 27] },
  ZA: { monthlyPeakSunHours: [5.93, 6.37, 5.64, 5.19, 4.72, 5.32, 5.43, 5.58, 6.0, 6.17, 5.49, 5.8], monthlyAmbientTempC: [22, 24, 23, 18, 15, 14, 9, 15, 19, 21, 21, 23] },
  GH: { monthlyPeakSunHours: [5.7, 5.69, 5.63, 5.29, 5.11, 4.1, 4.33, 4.52, 4.65, 4.92, 5.24, 5.45], monthlyAmbientTempC: [28, 29, 29, 29, 28, 26, 26, 25, 26, 27, 28, 28] },
  RW: { monthlyPeakSunHours: [4.33, 4.71, 4.34, 4.1, 4.55, 4.6, 5.72, 5.26, 4.48, 4.08, 4.11, 4.54], monthlyAmbientTempC: [21, 23, 21, 20, 20, 20, 22, 21, 20, 21, 20, 20] },
  UG: { monthlyPeakSunHours: [5.44, 5.34, 4.87, 4.9, 4.22, 4.03, 3.87, 4.24, 4.52, 4.65, 4.73, 4.47], monthlyAmbientTempC: [22, 23, 22, 22, 22, 20, 20, 21, 21, 21, 21, 21] },
  TZ: { monthlyPeakSunHours: [5.41, 5.84, 5.74, 5.32, 5.75, 5.8, 6.16, 6.42, 6.84, 6.14, 5.84, 5.71], monthlyAmbientTempC: [23, 25, 24, 21, 21, 20, 20, 21, 22, 23, 24, 25] },
  EG: { monthlyPeakSunHours: [4.28, 4.85, 5.89, 6.38, 6.54, 6.66, 6.66, 6.48, 6.26, 5.74, 4.78, 4.49], monthlyAmbientTempC: [13, 15, 17, 21, 25, 29, 27, 29, 27, 23, 20, 14] },
  DE: { monthlyPeakSunHours: [0.87, 2.81, 2.5, 5.05, 2.96, 4.49, 5.78, 5.35, 4.31, 2.27, 2.33, 0.89], monthlyAmbientTempC: [1, 4, 1, 13, 11, 16, 22, 23, 16, 10, 5, 3] },
  GB: { monthlyPeakSunHours: [1.4, 1.93, 3.6, 4.24, 4.18, 5.06, 4.25, 3.79, 3.6, 2.1, 1.71, 1.12], monthlyAmbientTempC: [6, 6, 7, 10, 13, 15, 18, 16, 16, 12, 8, 7] },
  ES: { monthlyPeakSunHours: [2.9, 3.95, 5.41, 4.89, 6.01, 6.52, 6.83, 6.37, 5.62, 4.3, 3.96, 3.81], monthlyAmbientTempC: [6, 5, 11, 12, 18, 24, 25, 28, 22, 14, 8, 4] },
  JP: { monthlyPeakSunHours: [4.12, 3.77, 4.3, 4.94, 4.32, 3.67, 4.26, 4.97, 3.78, 2.93, 3.66, 3.84], monthlyAmbientTempC: [5, 4, 9, 13, 18, 20, 25, 27, 24, 19, 12, 6] },
};

/** Code-side default for an unknown market (mirrors SUPPORTED_MARKETS[0]). */
const FALLBACK = MARKET_SOLAR_RESOURCE.KE;

export function solarResourceFor(countryCode: string): MarketSolarResource {
  return MARKET_SOLAR_RESOURCE[countryCode] ?? FALLBACK;
}

/** True when the market has its own verified sunshine profile (others borrow Kenya's). */
export function hasMarketSolarProfile(countryCode: string): boolean {
  return countryCode in MARKET_SOLAR_RESOURCE;
}
