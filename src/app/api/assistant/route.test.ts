import { beforeEach, expect, it, vi } from "vitest";
import { MockLanguageModelV3 } from "ai/test";
const mocks = vi.hoisted(() => ({ context: vi.fn(), reserve: vi.fn(), settle: vi.fn(), model: vi.fn(), log: vi.fn(), limit: vi.fn() }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("@/features/workspace/run-queries", () => ({ getRunRecord: vi.fn() }));
vi.mock("@/lib/security/ai-budget", () => ({ reserveAiBudget: mocks.reserve, settleAiBudget: mocks.settle }));
vi.mock("@/lib/security/reservations", () => ({ quotaFailure: () => false, QuotaExceeded: class extends Error {} }));
vi.mock("@/lib/ai/nvidia", () => ({ resolveModel: mocks.model, assistantModelName: () => "openai/gpt-oss-20b", assistantBindingSignature: () => "binding" }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: mocks.log, warn: vi.fn() } }));
vi.mock("@/lib/security/rate-limit", () => ({ apiRateLimiter: { check: mocks.limit }, getClientIp: () => "test", rateLimitKey: () => "test", rateLimitUnavailableResponse: () => new Response(null, { status: 503 }), tooManyRequestsResponse: () => new Response(null, { status: 429 }) }));
vi.mock("@/lib/ai/usage-evidence", () => ({ recordAiResponse: vi.fn(), recordAiFailure: vi.fn() }));
import { POST } from "./route";
const request = () => new Request("https://example.test/api/assistant", { method: "POST", body: JSON.stringify({ messages: [{ id: "one", role: "user", parts: [{ type: "text", text: "Hi" }] }] }) });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.context.mockResolvedValue({ organization: { id: "org" }, authUserId: "user" });
  mocks.limit.mockResolvedValue({ allowed: true, available: true });
  mocks.reserve.mockResolvedValue({ id: "reservation" });
});
it("reports the budget prerequisite and never contacts a model", async () => {
  mocks.reserve.mockRejectedValue(new Error("AI budget pricing is not configured"));
  const response = await POST(request());
  expect(response.status).toBe(503);
  const body = await response.json();
  expect(body.code).toBe("ai_budget_not_configured");
  expect(body.reference).toMatch(/^[a-f0-9-]{36}$/);
  expect(mocks.model).not.toHaveBeenCalled();
  expect(mocks.log.mock.calls[0][1]).toMatchObject({ phase: "budget", reference: body.reference });
});
it("delivers a safe actionable error for an asynchronous provider rejection", async () => {
  const model = new MockLanguageModelV3({ doStream: async () => { throw Object.assign(new Error("private provider content; Bearer key"), { statusCode: 401 }); } });
  mocks.model.mockReturnValue(model);
  const response = await POST(request());
  // Streaming has already started: verify the event body, not just HTTP 200.
  const body = await response.text();
  expect(body).toContain("The AI service rejected access");
  expect(body).toContain("Reference:");
  expect(body).not.toMatch(/private provider|Bearer key/);
  expect(model.doStreamCalls).toHaveLength(1);
  expect(mocks.log.mock.calls[0][1]).toMatchObject({ phase: "provider_stream", model: "openai/gpt-oss-20b", code: "provider_access_denied", providerStatus: 401 });
  expect(JSON.stringify(mocks.log.mock.calls)).not.toMatch(/private provider|Bearer key/);
  expect(mocks.settle).not.toHaveBeenCalled();
});
it("blocks anonymous callers before reserving budget or calling providers", async () => {
  mocks.context.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
  expect(mocks.reserve).not.toHaveBeenCalled();
  expect(mocks.model).not.toHaveBeenCalled();
});
