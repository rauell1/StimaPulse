import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  values: new Map<string, unknown>(),
  fail: false,
  config: {} as Record<string, string | undefined>,
  execute: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/config/runtime", () => ({ runtimeConfig: () => store.config }));
vi.mock("@/lib/observability/logger", () => ({ logger: { warn: vi.fn() } }));
vi.mock("@/db", () => ({ db: () => ({ execute: store.execute }) }));
vi.mock("@upstash/redis", () => ({
  Redis: class {
    async mget<T>(...keys: string[]) {
      if (store.fail) throw new Error("down");
      return keys.map((k) => store.values.get(k) ?? null) as unknown as T;
    }
    async set(key: string, value: unknown) {
      if (store.fail) throw new Error("down");
      store.values.set(key, value);
      return "OK";
    }
    async del(key: string) {
      if (store.fail) throw new Error("down");
      store.values.delete(key);
      return 1;
    }
  },
}));

import { ERASURE_BLOCKED_PREFIX, ERASURE_CLEAR_PREFIX, isUserErasureBlocked, markUserErased } from "./erasure-cache";

describe("erasure request Redis cache", () => {
  beforeEach(() => {
    store.values.clear();
    store.fail = false;
    store.execute.mockReset();
    store.config = { UPSTASH_REDIS_REST_URL: "https://example.upstash.io", UPSTASH_REDIS_REST_TOKEN: "token" };
  });

  it("caches negative erasure lookups in Redis and invalidates immediately on markUserErased", async () => {
    store.execute.mockResolvedValue({ rows: [] });
    expect(await isUserErasureBlocked("user-1")).toBe(false);
    expect(store.execute).toHaveBeenCalledTimes(1);
    expect(store.values.get(`${ERASURE_CLEAR_PREFIX}user-1`)).toBe("1");

    // Subsequent session checks do not query Postgres.
    expect(await isUserErasureBlocked("user-1")).toBe(false);
    expect(store.execute).toHaveBeenCalledTimes(1);

    // Recording account deletion blocks cached sessions immediately without waiting for TTL.
    await markUserErased("user-1");
    expect(store.values.has(`${ERASURE_CLEAR_PREFIX}user-1`)).toBe(false);
    expect(store.values.get(`${ERASURE_BLOCKED_PREFIX}user-1`)).toBe("1");
    expect(await isUserErasureBlocked("user-1")).toBe(true);
    expect(store.execute).toHaveBeenCalledTimes(1);
  });

  it("falls back to Postgres when Redis is unconfigured or errors", async () => {
    store.fail = true;
    store.execute.mockResolvedValueOnce({ rows: [{ "?column?": 1 }] });
    expect(await isUserErasureBlocked("user-2")).toBe(true);
    expect(store.execute).toHaveBeenCalledTimes(1);
  });
});
