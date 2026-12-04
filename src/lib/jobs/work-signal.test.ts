import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ values: new Map<string, unknown>(), fail: false, evals: [] as unknown[][], config: {} as Record<string, string | undefined> }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/config/runtime", () => ({ runtimeConfig: () => store.config }));
vi.mock("@/lib/observability/logger", () => ({ logger: { warn: vi.fn() } }));
vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get(key: string) { if (store.fail) throw new Error("down"); return store.values.get(key) ?? null; }
    async set(key: string, value: unknown) { if (store.fail) throw new Error("down"); store.values.set(key, value); return "OK"; }
    async eval(script: string, keys: string[], args: string[]) {
      store.evals.push([keys, args]);
      if (store.values.get(keys[0]) === args[0]) { store.values.delete(keys[0]); return 1; }
      return 0;
    }
  },
}));

import { CLEAR_AFTER_MS, FULL_RECONCILE_EVERY_MS, finishReconcile, markWorkPending, reconcileDecision } from "./work-signal";

const PENDING = "stimapulse:jobs:work-pending";
const FULL = "stimapulse:jobs:last-full-reconcile";
const now = 1_800_000_000_000;

describe("job work signal", () => {
  beforeEach(() => {
    store.values.clear();
    store.evals = [];
    store.fail = false;
    store.config = { UPSTASH_REDIS_REST_URL: "https://example.upstash.io", UPSTASH_REDIS_REST_TOKEN: "token" };
  });

  it("runs in full without Redis", async () => {
    store.config = {};
    expect(await reconcileDecision(now)).toEqual({ skip: false, token: null, reason: "no_redis" });
  });

  it("runs in full when Redis fails", async () => {
    store.fail = true;
    expect(await reconcileDecision(now)).toEqual({ skip: false, token: null, reason: "redis_error" });
  });

  it("runs in full when no full run is recorded, then skips until the period passes", async () => {
    expect(await reconcileDecision(now)).toMatchObject({ skip: false, reason: "periodic" });
    await finishReconcile(null, 0, now);
    expect(await reconcileDecision(now + 60_000)).toEqual({ skip: true });
    expect(await reconcileDecision(now + FULL_RECONCILE_EVERY_MS)).toMatchObject({ skip: false, reason: "periodic" });
  });

  it("runs in full while work is marked", async () => {
    store.values.set(FULL, now);
    await markWorkPending(now);
    const decision = await reconcileDecision(now + 1000);
    expect(decision).toMatchObject({ skip: false, reason: "work_pending" });
  });

  it("clears an old marker once no work is left", async () => {
    await markWorkPending(now);
    const token = String(store.values.get(PENDING));
    await finishReconcile(token, 0, now + CLEAR_AFTER_MS);
    expect(store.values.has(PENDING)).toBe(false);
  });

  it("keeps the marker while work remains", async () => {
    await markWorkPending(now);
    const token = String(store.values.get(PENDING));
    await finishReconcile(token, 2, now + CLEAR_AFTER_MS);
    expect(store.values.get(PENDING)).toBe(token);
  });

  it("keeps a fresh marker whose transaction may not have committed yet", async () => {
    await markWorkPending(now);
    const token = String(store.values.get(PENDING));
    await finishReconcile(token, 0, now + 60_000);
    expect(store.values.get(PENDING)).toBe(token);
  });

  it("never clears a newer marker set during the run", async () => {
    await markWorkPending(now);
    const token = String(store.values.get(PENDING));
    await markWorkPending(now + 1000);
    await finishReconcile(token, 0, now + CLEAR_AFTER_MS);
    expect(store.values.has(PENDING)).toBe(true);
  });
});
