import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ reserve: vi.fn(), execute: vi.fn(), config: vi.fn(), env: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: () => ({ execute: mocks.execute }) }));
vi.mock("./reservations", () => ({ reserveUsage: mocks.reserve }));
vi.mock("@/lib/config/runtime", () => ({ runtimeConfig: mocks.config }));
import { reserveAiBudget, settleAiBudget } from "./ai-budget";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.config.mockReturnValue({ AI_BILLING_MODE: "nvidia-free", AI_DAILY_REQUEST_LIMIT: 100 });
});
it("admits free calls without monetary prices but reserves each attempt", async () => {
  const reservation = await reserveAiBudget("org", 100, 1500);
  expect(mocks.reserve).toHaveBeenCalledWith("org", reservation.id, "ai-free-requests", 1, 100);
  await settleAiBudget(reservation, { inputTokens: 500, outputTokens: 100 });
  expect(mocks.execute).not.toHaveBeenCalled();
});
it("propagates free quota exhaustion without bypassing it", async () => {
  mocks.reserve.mockRejectedValue(new Error("quota exhausted"));
  await expect(reserveAiBudget("org", 100, 100)).rejects.toThrow("quota exhausted");
});
it("still blocks unconfigured metered requests", async () => {
  mocks.config.mockReturnValue({ AI_BILLING_MODE: "metered" });
  await expect(reserveAiBudget("org", 100, 100)).rejects.toThrow("pricing is not configured");
});
