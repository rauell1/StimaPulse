import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { parseStimaTracker } from "./stimatracker-parser";
import { tariffFixture } from "./stimatracker-fixture";

const mock = vi.hoisted(() => ({ execute: vi.fn(), select: vi.fn(), redisValues: new Map<string, string>() }));
vi.mock("@/db", () => ({ db: () => mock }));
vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get(key: string) { return mock.redisValues.get(key) ?? null; }
    async set(key: string, value: string) { mock.redisValues.set(key, value); return "OK"; }
    async del(key: string) { mock.redisValues.delete(key); return 1; }
  },
}));
import { KPLC_LATEST_CACHE_KEY, kplcSyncStore, latestKplcSnapshot } from "./kplc-store";

describe("durable scan lease and atomic publication SQL", () => {
  beforeEach(() => { vi.clearAllMocks(); mock.execute.mockResolvedValue({ rows: [{ id: "saved" }] }); });
  const dialect = new PgDialect();
  const now = new Date("2026-10-08T06:00:00Z");
  it("only acquires an absent or expired lease", async () => {
    expect(await kplcSyncStore.begin("my-run", now)).toBe(true);
    const query = dialect.sqlToQuery(mock.execute.mock.calls[0][0]);
    expect(query.sql).toContain("ON CONFLICT (component) DO UPDATE");
    expect(query.sql).toContain("operational_heartbeats.status <> 'running'");
    expect(query.params).toContainEqual(new Date(now.getTime() - 120_000));
    mock.execute.mockResolvedValueOnce({ rows: [] });
    expect(await kplcSyncStore.begin("another-run", now)).toBe(false);
  });
  it("publishes prices and records success in one owner-guarded statement", async () => {
    expect(await kplcSyncStore.finish("my-run", parseStimaTracker(tariffFixture(), now), true, 1)).toBe(true);
    expect(mock.execute).toHaveBeenCalledTimes(1);
    const query = dialect.sqlToQuery(mock.execute.mock.calls[0][0]);
    expect(query.sql).toContain("WITH owned AS");
    expect(query.sql).toContain("details->>'runId'=");
    expect(query.sql).toContain("INSERT INTO regional_presets");
    expect(query.sql).toContain("FROM owned RETURNING id");
    expect(query.params).toContain("my-run");
  });
  it("does not publish a duplicate version when rates are unchanged", async () => {
    await kplcSyncStore.finish("my-run", parseStimaTracker(tariffFixture(), now), false, 1);
    const query = dialect.sqlToQuery(mock.execute.mock.calls[0][0]);
    expect(query.sql).not.toContain("INSERT INTO regional_presets");
    expect(query.sql).toContain("details->>'runId'=");
  });
  it("cannot report successful persistence after ownership is lost", async () => {
    mock.execute.mockResolvedValueOnce({ rows: [] });
    expect(await kplcSyncStore.finish("expired-run", parseStimaTracker(tariffFixture(), now), true, 1)).toBe(false);
  });
  it("caches latestKplcSnapshot in Redis and invalidates on published rate changes", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    try {
      mock.redisValues.clear();
      const snapshot = parseStimaTracker(tariffFixture(), now);
      mock.select.mockReturnValue({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: vi.fn().mockResolvedValue([{ version: 3, data: snapshot }]),
            }),
          }),
        }),
      });
      const first = await latestKplcSnapshot();
      expect(first?.version).toBe(3);
      expect(mock.select).toHaveBeenCalledTimes(1);
      expect(mock.redisValues.has(KPLC_LATEST_CACHE_KEY)).toBe(true);

      const second = await latestKplcSnapshot();
      expect(second?.version).toBe(3);
      expect(mock.select).toHaveBeenCalledTimes(1);

      await kplcSyncStore.finish("my-run", snapshot, true, 4);
      expect(mock.redisValues.has(KPLC_LATEST_CACHE_KEY)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
