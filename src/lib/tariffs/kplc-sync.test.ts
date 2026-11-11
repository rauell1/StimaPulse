import { beforeEach, describe, expect, it, vi } from "vitest";
import { syncKplcTariffs, type KplcSyncStore } from "./kplc-sync";
import { parseStimaTracker } from "./stimatracker-parser";
import { historicFixture, tariffFixture } from "./stimatracker-fixture";

const now = new Date("2026-10-08T06:00:00Z");
describe("trusted tariff publication", () => {
  const store: KplcSyncStore = { begin: vi.fn(), latest: vi.fn(), finish: vi.fn(), fail: vi.fn() };
  beforeEach(() => { vi.resetAllMocks(); vi.mocked(store.begin).mockResolvedValue(true);
    vi.mocked(store.latest).mockResolvedValue(null); vi.mocked(store.finish).mockResolvedValue(true); });
  it("publishes a complete snapshot and returns identifiable success proof", async () => {
    const result = await syncKplcTariffs(store, async () => tariffFixture(), now, null);
    expect(result).toMatchObject({ job: "kplc-tariff-sync", status: "ok", tariffCount: 9, version: 1, pricesChanged: true });
    expect(result.runId).toMatch(/^[a-f0-9-]{36}$/);
    expect(store.finish).toHaveBeenCalledWith(result.runId, expect.objectContaining({ profiles: expect.any(Array) }), true, 1);
  });
  it("checks unchanged prices without creating another price version", async () => {
    vi.mocked(store.latest).mockResolvedValue({ version: 4, data: parseStimaTracker(tariffFixture(), now) });
    const result = await syncKplcTariffs(store, async () => tariffFixture(), now, null);
    expect(result).toMatchObject({ pricesChanged: false, version: 4 });
    expect(store.finish).toHaveBeenCalledWith(result.runId, expect.any(Object), false, 4);
  });
  it("refuses duplicate concurrent scans without fetching", async () => {
    vi.mocked(store.begin).mockResolvedValue(false);
    const fetcher = vi.fn();
    await expect(syncKplcTariffs(store, fetcher, now, null)).rejects.toThrow("scan_already_running");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("keeps prices unchanged on partial data or source failure", async () => {
    await expect(syncKplcTariffs(store, async () => "Access denied", now, null)).rejects.toThrow();
    expect(store.finish).not.toHaveBeenCalled();
    expect(store.fail).toHaveBeenCalled();
  });
  it("never reports success if persistence fails or lease ownership was lost", async () => {
    vi.mocked(store.finish).mockRejectedValueOnce(new Error("DB offline"));
    await expect(syncKplcTariffs(store, async () => tariffFixture(), now, null)).rejects.toThrow("scan_failed");
    vi.mocked(store.finish).mockResolvedValueOnce(false);
    await expect(syncKplcTariffs(store, async () => tariffFixture(), now, null)).rejects.toThrow("scan_superseded");
  });
  it("updates the monthly charges from the /historic page", async () => {
    // October 2026 per StimaTracker (EPRA gazette figures): FCC 3.22,
    // FERFA 0.87, IA 0.48, WARMA 0.01 KES/kWh. ERC, REP and VAT unchanged.
    const result = await syncKplcTariffs(store, async () => tariffFixture(), now, async () => historicFixture());
    expect(result).toMatchObject({ monthlyChargesUpdated: true, surchargesEffectiveFrom: "2026-10-01" });
    const snapshot = vi.mocked(store.finish).mock.calls[0][1];
    expect(snapshot.profiles[0].structure.surcharges).toMatchObject({ fccPerKwhMinor: 322, ferfaPerKwhMinor: 87, infaPerKwhMinor: 48, warmaPerKwhMinor: 1, ercPerKwhMinor: 8, repPercent: 5, vatPercent: 16 });
  });
  it("still updates base prices when the /historic page fails, keeping dated monthly charges", async () => {
    const result = await syncKplcTariffs(store, async () => tariffFixture(), now, async () => { throw new Error("offline"); });
    expect(result).toMatchObject({ status: "ok", monthlyChargesUpdated: false, surchargesEffectiveFrom: "2026-10-01" });
  });
});

