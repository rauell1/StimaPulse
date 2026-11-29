import { randomUUID } from "node:crypto";
import { logger } from "@/lib/observability/logger";
import { fetchStimaTracker, fetchStimaTrackerHistoric } from "./stimatracker-scan";
import { parseStimaTracker, parseStimaTrackerMonthly, TariffSourceError, type KplcSnapshot, type MonthlySurcharges } from "./stimatracker-parser";

export interface KplcSyncStore {
  begin(runId: string, startedAt: Date): Promise<boolean>;
  latest(): Promise<{ version: number; data: KplcSnapshot } | null>;
  finish(runId: string, snapshot: KplcSnapshot, changed: boolean, version: number): Promise<boolean>;
  fail(runId: string, code: string): Promise<void>;
}

export async function syncKplcTariffs(
  store: KplcSyncStore,
  fetcher: () => Promise<string> = () => fetchStimaTracker(),
  now = new Date(),
  historicFetcher: (() => Promise<string>) | null = () => fetchStimaTrackerHistoric(),
) {
  const runId = randomUUID();
  if (!await store.begin(runId, now)) throw new TariffSourceError("scan_already_running");
  try {
    const [html, previous] = await Promise.all([fetcher(), store.latest()]);
    // The monthly charges come from a second page. If it cannot be read or
    // parsed, base prices still update and the monthly charges keep their
    // previous dated values (reported as not updated).
    let monthly: MonthlySurcharges | null = null;
    if (historicFetcher) {
      try {
        monthly = parseStimaTrackerMonthly(await historicFetcher(), now);
      } catch {
        monthly = null;
      }
    }
    const snapshot = parseStimaTracker(html, now, previous?.data, monthly);
    const changed = previous?.data.ratesHash !== snapshot.ratesHash;
    const version = changed ? (previous?.version ?? 0) + 1 : previous!.version;
    if (!await store.finish(runId, snapshot, changed, version)) throw new TariffSourceError("scan_superseded");
    return { job: "kplc-tariff-sync", status: "ok", runId, checkedAt: now.toISOString(), pricesChanged: changed,
      version, tariffCount: snapshot.profiles.length, baseEffectiveFrom: snapshot.baseEffectiveFrom,
      surchargesEffectiveFrom: snapshot.surchargesEffectiveFrom,
      monthlyChargesUpdated: snapshot.monthlyUpdated,
      message: snapshot.monthlyUpdated ? "Electricity prices and monthly adjustments checked."
        : "Base electricity prices checked. Monthly adjustments retain their previous dated values." };
  } catch (error) {
    const code = error instanceof TariffSourceError ? error.code : "scan_failed";
    logger.error("kplc tariff sync failed", {
      runId,
      code,
      message: error instanceof Error ? error.message : String(error),
    });
    await store.fail(runId, code);
    throw new TariffSourceError(code);
  }
}
