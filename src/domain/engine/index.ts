import {
  previewInputsSchema,
  SCHEMA_VERSION,
  type PreviewInputs,
  type PreviewResult,
  type ValidationWarning,
} from "../schema";
import { solarProfile, type SolarHour } from "./solar";
import { scheduleEv } from "./ev";
import {
  runDispatch,
  CONSERVATION_TOLERANCE_FRAC,
  priceByHour,
} from "./dispatch";
import { computeFinancialSummary, type EmissionContext } from "./financial";

/**
 * Deterministic browser preview engine.
 *
 * Authority is always "preview" - results are for immediate planning
 * feedback and are never a substitute for a persisted authoritative server
 * run. Identical inputs produce identical outputs (no randomness, no clock
 * in any calculated value; metadata.createdAt is presentation only).
 */

export const ENGINE_NAME = "StimaPulse-preview-ts";
export const SERVER_ENGINE_NAME = "StimaPulse-server-ts";
export const ENGINE_VERSION = "1.1.0";

function collectWarnings(
  inputs: PreviewInputs,
  result: Pick<PreviewResult, "dispatch">,
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const d = result.dispatch;

  if (inputs.solarResource.irradianceBasis === "horizontal") warnings.push({ code: "horizontal-sunlight", severity: "info", message: "This planning preview uses sunlight on a flat surface. The hourly assessment adjusts for panel direction when available." });

  if (d.unservedKwhDay > 1e-9) {
    warnings.push({
      code: "unserved-demand",
      severity: "error",
      message: `${d.unservedKwhDay.toFixed(1)} kWh/day of demand cannot be served by this system.`,
    });
  }
  if (d.evUnservedKwhDay > 1e-9) {
    warnings.push({
      code: "ev-window-too-small",
      severity: "warning",
      message: `${d.evUnservedKwhDay.toFixed(1)} kWh/day of EV charging does not fit its arrival-departure windows.`,
    });
  }
  if (d.clippedKwhDay > 0.02 * Math.max(d.solarKwhDay, 1e-9)) {
    warnings.push({
      code: "inverter-clipping",
      severity: "warning",
      message: `Inverter clipping loses ${d.clippedKwhDay.toFixed(1)} kWh/day; consider a larger inverter or smaller array.`,
    });
  }
  if (d.curtailedKwhDay > 1e-9 && !inputs.grid.exportAllowed) {
    warnings.push({
      code: "curtailment-no-export",
      severity: "info",
      message: `${d.curtailedKwhDay.toFixed(1)} kWh/day of solar is curtailed (export is disabled in these assumptions).`,
    });
  }
  if (
    d.curtailedKwhDay > 1e-9 &&
    inputs.grid.exportAllowed &&
    inputs.grid.exportLimitKw !== undefined
  ) {
    warnings.push({
      code: "curtailment-export-cap",
      severity: "warning",
      message: `${d.curtailedKwhDay.toFixed(1)} kWh/day of solar is curtailed by the ${inputs.grid.exportLimitKw.toFixed(1)} kW export cap; a larger battery could capture it.`,
    });
  }
  if (inputs.battery.usableKwh > 0 && inputs.battery.reserveFrac > 0.5) {
    warnings.push({
      code: "high-reserve",
      severity: "info",
      message: "More than half the battery is held in reserve; usable storage is limited.",
    });
  }
  if (inputs.pv.dcKwp > 0 && inputs.pv.dcKwp / inputs.inverter.acKw > 1.6) {
    warnings.push({
      code: "high-dc-ac-ratio",
      severity: "warning",
      message: "DC/AC ratio above 1.6 will clip heavily in strong sun.",
    });
  }
  return warnings;
}

export function runPreview(
  rawInputs: unknown,
  emissions: EmissionContext = { gridKgCo2PerKwh: null },
): PreviewResult {
  return runEngine(rawInputs, emissions, "preview", ENGINE_NAME);
}

/**
 * Authoritative server run: identical physics and finance to the preview
 * (cross-engine parity is asserted by test), stamped with the server engine
 * name and authority. When Python engines arrive (ADR-0002), they slot in
 * behind this same signature and the parity suite gates their acceptance.
 */
export function runAuthoritativeServer(
  rawInputs: unknown,
  emissions: EmissionContext = { gridKgCo2PerKwh: null },
  solarOverride?: SolarHour[],
): PreviewResult {
  return runEngine(rawInputs, emissions, "authoritative", SERVER_ENGINE_NAME, solarOverride);
}

function runEngine(
  rawInputs: unknown,
  emissions: EmissionContext,
  authority: "preview" | "authoritative",
  engineName: string,
  solarOverride?: SolarHour[],
): PreviewResult {
  const inputs = previewInputsSchema.parse(rawInputs);
  priceByHour(inputs.tariff); // fail fast on gappy tariffs

  if (solarOverride && (solarOverride.length !== 24 || solarOverride.some(h => !Number.isFinite(h.acKw) || h.acKw < 0 || h.acKw > inputs.inverter.acKw + 1e-6 || !Number.isFinite(h.irradianceWm2) || h.irradianceWm2 < 0 || !Number.isFinite(h.clippedKw) || h.clippedKw < 0))) throw new Error("Invalid saved solar profile.");
  const solar = solarOverride ?? solarProfile(inputs);
  const surplus = solar.map((s, h) => s.acKw - inputs.loadKwByHour[h]);
  const ev = scheduleEv(inputs.ev, surplus);
  const { hours, summary } = runDispatch(inputs, solar, ev.evKwByHour, ev.unservedKwh);

  const throughput =
    summary.solarKwhDay +
    summary.gridImportKwhDay +
    summary.generatorKwhDay +
    summary.batteryThroughputKwhDay;
  if (
    Math.abs(summary.conservationResidualKwh) >
    CONSERVATION_TOLERANCE_FRAC * Math.max(throughput, 1)
  ) {
    // A conservation failure is an engine bug, never a user problem.
    throw new Error(
      `Energy conservation violated: residual ${summary.conservationResidualKwh} kWh.`,
    );
  }

  const financial = computeFinancialSummary(inputs, hours, summary, emissions);
  const warnings = collectWarnings(inputs, { dispatch: summary }).filter(warning => !solarOverride || warning.code !== "horizontal-sunlight");

  return {
    hours,
    dispatch: summary,
    financial,
    warnings,
    metadata: {
      engineName,
      engineVersion: ENGINE_VERSION,
      schemaVersion: SCHEMA_VERSION,
      authority,
      regionalDataVersions: inputs.regionalDataVersions,
      createdAt: new Date().toISOString(),
    },
  };
}
