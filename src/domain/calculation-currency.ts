import { ENGINE_VERSION } from "./engine";

/**
 * Engine version from which saved results carry the November 2026
 * calculation-audit corrections (periodic battery day, whole-year money,
 * no double-counted cloud, LCOE on useful energy, demand charges, outage
 * backup, energy-based sizing in 1.2.0, plus PVGIS-verified sunshine and the
 * reflection loss in 1.3.0).
 */
export const AUDITED_ENGINE_VERSION = "1.3.0";

function parts(version: string): number[] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  return match ? match.slice(1, 4).map(Number) : null;
}

/** True when a saved run was produced by an engine older than the audited one (or an unreadable version). */
export function calculationOutdated(engineVersion: string | null | undefined): boolean {
  const found = engineVersion ? parts(engineVersion) : null;
  const audited = parts(AUDITED_ENGINE_VERSION)!;
  if (!found) return true;
  for (let i = 0; i < 3; i++) {
    if (found[i] !== audited[i]) return found[i] < audited[i];
  }
  return false;
}

/** Plain-language notice shown wherever an outdated run's figures appear. */
export function outdatedCalculationNotice(engineVersion: string | null | undefined): string {
  return `These figures were calculated with an earlier engine (${engineVersion || "unknown version"}). The November 2026 calculation review corrected how savings, payback, solar yield and system size are worked out, and some earlier savings were overstated. Recalculate this option (engine ${ENGINE_VERSION}) before relying on these figures or sharing them.`;
}
