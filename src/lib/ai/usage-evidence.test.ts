import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ heartbeat: vi.fn(), values: vi.fn(), warn: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: () => ({ insert: () => ({ values: mocks.values }) }) }));
vi.mock("@/lib/operations/heartbeat-store", () => ({ recordHeartbeat: mocks.heartbeat }));
vi.mock("@/lib/observability/logger", () => ({ logger: { warn: mocks.warn } }));
import { assistantProviderHealth, recordAiResponse, recordAiFailure, reportedUsage } from "./usage-evidence";
beforeEach(() => vi.resetAllMocks());
it("distinguishes unreported tokens from real counts and derives a known total", () => {
  expect(reportedUsage({})).toEqual({ promptTokens: "Not reported", completionTokens: "Not reported", totalTokens: "Not reported" });
  expect(reportedUsage({ inputTokens: 10, outputTokens: 5 }).totalTokens).toBe("15");
  expect(reportedUsage({ totalTokens: 20 }).promptTokens).toBe("Not reported");
  expect(reportedUsage({ inputTokens: -1 }).promptTokens).toBe("Not reported");
});
it("records the returned model and verifies success even if usage storage fails", async () => {
  mocks.values.mockRejectedValue(new Error("db failed"));
  await recordAiResponse({ configuredModel: "requested", actualModel: "returned", binding: "hash", usage: { totalTokens: 12 } });
  expect(mocks.values).toHaveBeenCalledWith({ model: "returned", promptTokens: "Not reported", completionTokens: "Not reported", totalTokens: "12" });
  expect(mocks.heartbeat).toHaveBeenCalledWith("nvidia-assistant", "ok", { binding: "hash", configuredModel: "requested", actualModel: "returned" });
});
it("does not use document success as assistant evidence", async () => {
  await recordAiResponse({ configuredModel: "doc", workload: "document", usage: {} });
  expect(mocks.heartbeat.mock.calls[0][0]).toBe("nvidia-document");
});
it("requires recent evidence for the current credential/model binding", () => {
  const now = Date.now();
  const row = { component: "nvidia-assistant", status: "ok", lastSeenAt: new Date(now), details: { binding: "current", actualModel: "returned" } };
  expect(assistantProviderHealth([row], "current", "configured", now).status).toBe("ok");
  expect(assistantProviderHealth([row], "changed", "configured", now).status).toBe("warning");
  expect(assistantProviderHealth([row], "current", "configured", now + 25 * 3600000).status).toBe("warning");
  expect(assistantProviderHealth([{ ...row, status: "error" }], "current", "configured", now).status).toBe("error");
});
it("records safe failure evidence", async () => {
  await recordAiFailure("hash", "provider_access_denied");
  expect(mocks.heartbeat).toHaveBeenCalledWith("nvidia-assistant", "error", { binding: "hash", code: "provider_access_denied" });
});
