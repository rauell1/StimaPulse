import { randomUUID } from "node:crypto";
import { fetchStimaTracker } from "./stimatracker-scan";
import { parseStimaTracker, TariffSourceError, type KplcSnapshot } from "./stimatracker-parser";

export interface KplcSyncStore {
  begin(runId: string, startedAt: Date): Promise<boolean>;
  latest(): Promise<{ version: number; data: KplcSnapshot } | null>;
  finish(runId: string, snapshot: KplcSnapshot, changed: boolean, version: number): Promise<boolean>;
  fail(runId: string, code: string): Promise<void>;
}

export async function syncKplcTariffs(store: KplcSyncStore, fetcher = fetchStimaTracker, now = new Date()) {
  const runId = randomUUID();
  if (!await store.begin(runId, now)) throw new TariffSourceError("scan_already_running");
  try {
    const [html, previous] = await Promise.all([fetcher(), store.latest()]);
    const snapshot = parseStimaTracker(html, now, previous?.data);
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
    await store.fail(runId, code);
    throw new TariffSourceError(code);
  }
}
