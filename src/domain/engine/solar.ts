import type { PreviewInputs } from "../schema";

/**
 * Deterministic hourly PV model for the representative day.
 *
 * Irradiance shape: sin² arc between SUNRISE and SUNSET, scaled so the day
 * integrates to `peakSunHours` kWh/m² (i.e. hours of 1 kW/m² equivalent).
 * This is a documented simplification of V1's NASA-POWER hourly baseline -
 * the authoritative server engine (Phase 5) re-attaches measured data.
 * Cell temperature uses the standard NOCT formula; power derates linearly
 * with the module's gamma coefficient. Losses are applied on the DC side;
 * inverter efficiency and AC clipping are applied here so dispatch sees
 * net AC power.
 */

const SUNRISE = 6;
const SUNSET = 18;
const STC_IRRADIANCE_W_M2 = 1000;
const STC_CELL_TEMP_C = 25;

export interface SolarHour {
  /** Plane-of-array irradiance, W/m². */
  irradianceWm2: number;
  /** Net AC output after derating, losses, efficiency, and clipping. */
  acKw: number;
  /** AC power lost to inverter clipping this hour. */
  clippedKw: number;
}

export function irradianceShape(): number[] {
  // Unnormalized sin² arc; zero outside daylight.
  const shape = Array.from({ length: 24 }, (_, h) => {
    if (h < SUNRISE || h >= SUNSET) return 0;
    const t = (h + 0.5 - SUNRISE) / (SUNSET - SUNRISE);
    return Math.sin(Math.PI * t) ** 2;
  });
  const sum = shape.reduce((a, b) => a + b, 0);
  return shape.map((v) => v / sum);
}

export function solarProfile(
  inputs: Pick<
    PreviewInputs,
    "solarResource" | "pv" | "inverter" | "cloudFactorByHour"
  >,
): SolarHour[] {
  const { solarResource, pv, inverter, cloudFactorByHour } = inputs;
  const shape = irradianceShape();

  return shape.map((frac, hour) => {
    // frac of the day's insolation delivered this hour → average W/m²,
    // reduced by that hour's cloud factor (1 = clear sky).
    const cloud = cloudFactorByHour?.[hour] ?? 1;
    const irradianceWm2 = frac * solarResource.peakSunHours * 1000 * cloud;
    if (pv.dcKwp === 0 || irradianceWm2 === 0) {
      return { irradianceWm2, acKw: 0, clippedKw: 0 };
    }
    // NOCT cell temperature model.
    const cellTempC =
      solarResource.ambientTempC + ((pv.noctC - 20) / 800) * irradianceWm2;
    const tempDerate = Math.max(
      0,
      1 + pv.gammaFracPerC * (cellTempC - STC_CELL_TEMP_C),
    );
    const dcKw =
      pv.dcKwp *
      (irradianceWm2 / STC_IRRADIANCE_W_M2) *
      tempDerate *
      (1 - pv.soilingLossFrac) *
      (1 - pv.otherLossFrac);
    const acBeforeClip = dcKw * inverter.efficiencyFrac;
    const acKw = Math.min(acBeforeClip, inverter.acKw);
    return { irradianceWm2, acKw, clippedKw: Math.max(0, acBeforeClip - acKw) };
  });
}
