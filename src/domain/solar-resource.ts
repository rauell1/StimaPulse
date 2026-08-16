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

export const SOLAR_RESOURCE_VERSION = "safaricharge-solar-v1";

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
 *   (safaricharge-solar-v1) used when no site measurement is attached.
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
  if (/safaricharge-solar/.test(value)) {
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
    monthlyPeakSunHours: [6.1, 6.3, 6.0, 5.3, 5.0, 5.1, 5.0, 5.4, 6.0, 6.2, 5.9, 6.0],
    monthlyAmbientTempC: [24, 25, 25, 24, 23, 23, 22, 23, 25, 25, 24, 24],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  NG: {
    monthlyPeakSunHours: [4.8, 5.0, 5.2, 5.1, 4.8, 4.2, 3.7, 3.8, 4.1, 4.6, 4.8, 4.7],
    monthlyAmbientTempC: [31, 33, 33, 33, 32, 30, 29, 29, 30, 31, 32, 31],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  ZA: {
    monthlyPeakSunHours: [6.7, 6.3, 5.9, 5.2, 4.6, 4.2, 4.4, 5.0, 5.6, 6.1, 6.3, 6.6],
    monthlyAmbientTempC: [23, 22, 21, 18, 15, 12, 12, 15, 19, 21, 22, 23],
    tiltDeg: 25,
    snowMonths: [],
    snowLossFrac: 0,
  },
  GH: {
    monthlyPeakSunHours: [5.0, 5.3, 5.4, 5.2, 4.9, 4.3, 4.0, 4.0, 4.3, 4.9, 5.1, 5.0],
    monthlyAmbientTempC: [30, 31, 31, 31, 30, 29, 28, 28, 29, 30, 31, 30],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  RW: {
    monthlyPeakSunHours: [5.4, 5.6, 5.3, 4.9, 5.0, 5.2, 5.4, 5.5, 5.7, 5.5, 5.3, 5.3],
    monthlyAmbientTempC: [24, 24, 24, 23, 23, 23, 23, 24, 25, 25, 24, 24],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  UG: {
    monthlyPeakSunHours: [5.4, 5.5, 5.3, 5.0, 5.0, 5.1, 5.2, 5.3, 5.4, 5.4, 5.2, 5.3],
    monthlyAmbientTempC: [26, 26, 26, 25, 25, 25, 24, 25, 25, 26, 26, 26],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  TZ: {
    monthlyPeakSunHours: [5.3, 5.5, 5.2, 4.6, 4.4, 4.4, 4.5, 4.9, 5.3, 5.5, 5.4, 5.2],
    monthlyAmbientTempC: [28, 29, 29, 28, 27, 26, 25, 26, 27, 28, 29, 28],
    tiltDeg: 15,
    snowMonths: [],
    snowLossFrac: 0,
  },
  EG: {
    monthlyPeakSunHours: [5.4, 6.0, 6.4, 6.9, 7.2, 7.5, 7.3, 7.0, 6.5, 6.0, 5.5, 5.2],
    monthlyAmbientTempC: [18, 20, 23, 27, 31, 33, 34, 34, 32, 28, 24, 20],
    tiltDeg: 25,
    snowMonths: [],
    snowLossFrac: 0,
  },
  DE: {
    // High-latitude European winter: December is roughly a tenth of June.
    monthlyPeakSunHours: [0.7, 1.2, 2.2, 3.6, 5.0, 5.4, 5.5, 4.9, 3.6, 2.2, 1.1, 0.6],
    monthlyAmbientTempC: [2, 3, 6, 10, 15, 18, 20, 20, 16, 11, 6, 3],
    tiltDeg: 35,
    snowMonths: [12, 1, 2],
    snowLossFrac: 0.08,
  },
  GB: {
    monthlyPeakSunHours: [0.6, 1.1, 2.0, 3.3, 4.7, 5.0, 5.2, 4.6, 3.3, 2.0, 1.0, 0.5],
    monthlyAmbientTempC: [5, 5, 8, 11, 15, 18, 20, 20, 17, 13, 9, 6],
    tiltDeg: 35,
    snowMonths: [12, 1, 2],
    snowLossFrac: 0.05,
  },
  ES: {
    monthlyPeakSunHours: [2.6, 3.4, 4.5, 5.6, 6.6, 7.3, 7.6, 6.9, 5.8, 4.3, 3.0, 2.4],
    monthlyAmbientTempC: [8, 10, 13, 16, 20, 25, 29, 28, 24, 18, 12, 9],
    tiltDeg: 30,
    snowMonths: [],
    snowLossFrac: 0,
  },
  JP: {
    // Subtropical latitude with a rainy-season dip in June-July.
    monthlyPeakSunHours: [2.6, 3.2, 3.9, 4.5, 4.9, 4.3, 4.6, 5.1, 4.2, 3.4, 2.8, 2.4],
    monthlyAmbientTempC: [6, 7, 11, 16, 21, 24, 28, 29, 25, 19, 13, 8],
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
