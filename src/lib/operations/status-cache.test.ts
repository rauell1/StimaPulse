import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  values: new Map<string, unknown>(),
  fail: false,
  config: {} as Record<string, string | undefined>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/config/runtime", () => ({ runtimeConfig: () => store.config }));
vi.mock("@/lib/observability/logger", () => ({ logger: { warn: vi.fn() } }));
vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get(key: string) { if (store.fail) throw new Error("down"); return store.values.get(key) ?? null; }
    async set(key: string, value: unknown) { if (store.fail) throw new Error("down"); store.values.set(key, value); return "OK"; }
    async del(key: string) { if (store.fail) throw new Error("down"); store.values.delete(key); return 1; }
    async eval(_script: string, keys: string[], args: string[]) {
      if (store.values.get(keys[0]) === args[0]) { store.values.delete(keys[0]); return 1; }
      return 0;
    }
  },
}));

import { MAINTENANCE_OVERDUE_AFTER_MS } from "./heartbeat";
import {
  OPS_CLEAR_AFTER_MS,
  OPS_DIRTY_KEY,
  OPS_SNAPSHOT_KEY,
  loadScheduledOperationsReasons,
  markOperationsDirty,
  recordHeartbeatInCache,
} from "./status-cache";

function cleanReport(maintenanceLastRunAt: string | null = "2026-12-05T06:00:00.000Z") {
  return {
    background: { status: "ok" as const, reasons: [] },
    status: "ok" as const,
    reasons: [] as string[],
    jobs: { queued: 0, failed: 0, expired: 0, oldest_seconds: 0 },
    scanner: {
      state: "offline" as const,
      reportedStatus: "ok",
      lastSeenAt: "2026-11-14T15:18:56.556Z",
      engine: "ClamAV",
      definitionsAt: "2026-11-14T06:24:17.000Z",
      definitionsStale: true,
      lastError: null,
      consecutiveErrors: 0,
    },
    maintenance: { state: "ok" as const, lastRunAt: maintenanceLastRunAt, failedTasks: [] },
  };
}

describe("operations status Redis cache", () => {
  const t0600 = Date.parse("2026-12-05T06:00:08Z");

  beforeEach(() => {
    store.values.clear();
    store.fail = false;
    store.config = { UPSTASH_REDIS_REST_URL: "https://example.upstash.io", UPSTASH_REDIS_REST_TOKEN: "token" };
  });

  it("queries SQL once per six-hour UTC slot when clean, skipping intermediate hours", async () => {
    const loader = vi.fn().mockResolvedValue(cleanReport());
    expect(await loadScheduledOperationsReasons({}, loader, t0600)).toEqual([]);
    expect(loader).toHaveBeenCalledTimes(1);

    // 07:00, 08:00, 11:00 UTC within the 06:00-12:00 slot skip SQL.
    expect(await loadScheduledOperationsReasons({}, loader, t0600 + 3600_000)).toEqual([]);
    expect(await loadScheduledOperationsReasons({}, loader, t0600 + 5 * 3600_000)).toEqual([]);
    expect(loader).toHaveBeenCalledTimes(1);

    // 12:00 UTC starts the next six-hour slot and re-verifies against SQL.
    expect(await loadScheduledOperationsReasons({}, loader, Date.parse("2026-12-05T12:00:05Z"))).toEqual([]);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("re-queries SQL immediately when dirty or when jobs are pending, keeping fresh markers for 12 minutes", async () => {
    const loader = vi.fn().mockResolvedValue(cleanReport());
    await loadScheduledOperationsReasons({}, loader, t0600);
    expect(loader).toHaveBeenCalledTimes(1);

    const t0655 = Date.parse("2026-12-05T06:55:00Z");
    await markOperationsDirty(t0655);

    // 07:00 UTC is only 5 minutes after 06:55 (< 12 min), so SQL runs AND dirty stays set.
    await loadScheduledOperationsReasons({}, loader, Date.parse("2026-12-05T07:00:05Z"));
    expect(loader).toHaveBeenCalledTimes(2);
    expect(store.values.has(OPS_DIRTY_KEY)).toBe(true);

    // 08:00 UTC is 65 minutes after 06:55 (>= 12 min), so SQL runs once more and clears dirty.
    await loadScheduledOperationsReasons({}, loader, t0655 + OPS_CLEAR_AFTER_MS + 1000);
    expect(loader).toHaveBeenCalledTimes(3);
    expect(store.values.has(OPS_DIRTY_KEY)).toBe(false);
  });

  it("never caches unhealthy reports and re-queries SQL when maintenance crosses its overdue deadline", async () => {
    const staleMaint = new Date(t0600 - MAINTENANCE_OVERDUE_AFTER_MS + 1800_000).toISOString();
    const loader = vi.fn()
      .mockResolvedValueOnce(cleanReport(staleMaint))
      .mockResolvedValueOnce({ ...cleanReport(staleMaint), status: "attention_required", reasons: ["maintenance_overdue"] });

    expect(await loadScheduledOperationsReasons({}, loader, t0600)).toEqual([]);
    // One hour later maintenance is past 26h, forcing live SQL verification.
    expect(await loadScheduledOperationsReasons({}, loader, t0600 + 3600_000)).toEqual(["maintenance_overdue"]);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(store.values.has(OPS_SNAPSHOT_KEY)).toBe(false);
  });

  it("refreshes cached maintenance timestamp on ok heartbeat and marks dirty on failed heartbeat", async () => {
    const loader = vi.fn().mockResolvedValue(cleanReport("2026-12-04T05:00:00.000Z"));
    await loadScheduledOperationsReasons({}, loader, t0600);
    await recordHeartbeatInCache("daily-maintenance", "ok", new Date("2026-12-05T06:30:00.000Z"));
    expect(await loadScheduledOperationsReasons({}, loader, t0600 + 3600_000)).toEqual([]);
    expect(loader).toHaveBeenCalledTimes(1);

    await recordHeartbeatInCache("daily-maintenance", "failed", new Date("2026-12-05T07:30:00.000Z"));
    expect(store.values.has(OPS_DIRTY_KEY)).toBe(true);
  });

  it("fails open to SQL when Redis throws or test mode is requested", async () => {
    const loader = vi.fn().mockResolvedValue(cleanReport());
    await loadScheduledOperationsReasons({}, loader, t0600);
    await loadScheduledOperationsReasons({ test: true }, loader, t0600 + 60_000);
    expect(loader).toHaveBeenCalledTimes(2);

    store.fail = true;
    await loadScheduledOperationsReasons({}, loader, t0600 + 120_000);
    expect(loader).toHaveBeenCalledTimes(3);
  });
});
