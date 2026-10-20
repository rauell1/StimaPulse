import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.fn();
vi.mock("@/db", () => ({ db: () => ({ execute }) }));

describe("customersReady", () => {
  beforeEach(() => {
    vi.resetModules();
    execute.mockReset();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("stays off before the migration and rechecks at most once a minute", async () => {
    const { customersReady } = await import("./availability");
    execute.mockResolvedValue({ rows: [{ ok: false }] });
    expect(await customersReady()).toBe(false);
    expect(await customersReady()).toBe(false);
    expect(execute).toHaveBeenCalledTimes(1);

    execute.mockResolvedValue({ rows: [{ ok: true }] });
    vi.advanceTimersByTime(61_000);
    expect(await customersReady()).toBe(true);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("stays on once the migration is found, without querying again", async () => {
    const { customersReady } = await import("./availability");
    execute.mockResolvedValue({ rows: [{ ok: true }] });
    expect(await customersReady()).toBe(true);
    vi.advanceTimersByTime(120_000);
    expect(await customersReady()).toBe(true);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("treats a failed check as not ready", async () => {
    const { customersReady } = await import("./availability");
    execute.mockRejectedValue(new Error("connection reset"));
    expect(await customersReady()).toBe(false);
  });
});
