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
    async eval(_script: string, keys: string[], args: string[]) {
      if (store.values.get(keys[0]) === args[0]) { store.values.delete(keys[0]); return 1; }
      return 0;
    }
  },
}));

import { CLEAR_AFTER_MS } from "@/lib/jobs/work-signal";
import {
  PLAN_NOTIFICATIONS_PENDING_KEY,
  finishPlanNotifications,
  markPlanNotificationsPending,
  planNotificationsDecision,
} from "./work-signal";

describe("plan notifications work signal", () => {
  const t0600 = Date.parse("2026-12-05T06:00:05Z");

  beforeEach(() => {
    store.values.clear();
    store.fail = false;
    store.config = { UPSTASH_REDIS_REST_URL: "https://example.upstash.io", UPSTASH_REDIS_REST_TOKEN: "token" };
  });

  it("skips between shared six-hour slots when nothing is pending, and fails open on Redis error", async () => {
    expect(await planNotificationsDecision(t0600)).toEqual({ skip: false, token: null, reason: "periodic" });
    await finishPlanNotifications(null, 0, t0600);
    expect(await planNotificationsDecision(t0600 + 60_000)).toEqual({ skip: true });
    store.fail = true;
    expect(await planNotificationsDecision(t0600 + 60_000)).toEqual({ skip: false, token: null, reason: "redis_error" });
  });

  it("raises a pending marker if a periodic run discovers remaining outbox rows", async () => {
    await finishPlanNotifications(null, 2, t0600);
    expect(store.values.has(PLAN_NOTIFICATIONS_PENDING_KEY)).toBe(true);
    const decision = await planNotificationsDecision(t0600 + 60_000);
    expect(decision).toMatchObject({ skip: false, reason: "work_pending" });
  });

  it("clears an aged pending marker once all outbox rows are sent", async () => {
    await markPlanNotificationsPending(t0600);
    const token = String(store.values.get(PLAN_NOTIFICATIONS_PENDING_KEY));
    await finishPlanNotifications(token, 0, t0600 + CLEAR_AFTER_MS);
    expect(store.values.has(PLAN_NOTIFICATIONS_PENDING_KEY)).toBe(false);
  });
});
