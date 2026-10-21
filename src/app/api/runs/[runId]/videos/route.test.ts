import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), run: vi.fn(), create: vi.fn(), list: vi.fn(), allowed: true, enabled: true,
  actor: { planTier: "pro", planExpiresAt: null as Date | null },
}));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.auth } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: async () => ({ organization: { id: "11111111-1111-4111-8111-111111111111", name: "Org" } }) }));
vi.mock("@/features/workspace/document-brand", () => ({ getDocumentBrand: async () => ({ name: "Rauell Systems", contactEmail: "sales@example.test" }) }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: async () => mocks.actor }));
vi.mock("@/lib/authz/policy", () => ({ can: () => mocks.allowed }));
vi.mock("@/features/workspace/run-queries", () => ({ getRunRecord: mocks.run }));
vi.mock("@/lib/security/rate-limit", () => ({ apiRateLimiter: { check: async () => ({ allowed: true }) }, rateLimitUnavailableResponse: vi.fn(), tooManyRequestsResponse: vi.fn() }));
vi.mock("@/features/proposal-videos/service", () => ({
  VIDEO_FORMATS: ["landscape", "vertical"],
  proposalVideosEnabled: () => mocks.enabled,
  createRunVideos: mocks.create,
  listRunVideos: mocks.list,
  runCustomerName: async () => "Amani Hardware Ltd",
}));
import { GET, POST } from "./route";

const params = { params: Promise.resolve({ runId: "22222222-2222-4222-8222-222222222222" }) };
const post = (body: unknown = { formats: ["vertical", "landscape"] }, origin = "https://example.test") =>
  new Request("https://example.test/api/runs/x/videos", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });

describe("proposal video API", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.allowed = true;
    mocks.enabled = true;
    mocks.actor = { planTier: "pro", planExpiresAt: null };
    mocks.auth.mockResolvedValue({ data: { user: { id: "user", name: "Wanjiku Mwangi", email: "wanjiku@example.test" } } });
    const { baseFixture } = await import("@/domain/engine/fixtures");
    const { runAuthoritativeServer } = await import("@/domain/engine");
    const inputs = baseFixture();
    mocks.run.mockResolvedValue({
      id: "22222222-2222-4222-8222-222222222222", scenarioName: "Option A", siteName: "Thika Road", timezone: "Africa/Nairobi", organizationName: "Org",
      authority: "authoritative", status: "succeeded", inputs, outputs: runAuthoritativeServer(inputs), createdAt: new Date(), completedAt: new Date(),
    });
    mocks.create.mockResolvedValue([{ format: "vertical", outcome: "started" }, { format: "landscape", outcome: "started" }]);
    mocks.list.mockResolvedValue([]);
  });

  it("rejects cross-origin requests before reading the session", async () => {
    expect((await POST(post(undefined, "https://other.test"), params)).status).toBe(403);
    expect(mocks.auth).not.toHaveBeenCalled();
  });

  it("requires a session, permission, the feature and Pro before rendering", async () => {
    mocks.auth.mockResolvedValueOnce({ data: null });
    expect((await POST(post(), params)).status).toBe(401);
    mocks.allowed = false;
    expect((await POST(post(), params)).status).toBe(403);
    mocks.allowed = true;
    mocks.enabled = false;
    expect((await POST(post(), params)).status).toBe(503);
    mocks.enabled = true;
    mocks.actor = { planTier: "free", planExpiresAt: null };
    const free = await POST(post(), params);
    expect(free.status).toBe(403);
    expect((await free.json()).error).toContain("Pro");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("refuses quick estimates and unknown formats", async () => {
    mocks.run.mockResolvedValueOnce({ ...(await mocks.run()), authority: "preview" });
    expect((await POST(post(), params)).status).toBe(409);
    expect((await POST(post({ formats: ["square"] }), params)).status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("starts the requested formats with the sender's details and the Pro allowance", async () => {
    const response = await POST(post(), params);
    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const call = mocks.create.mock.calls[0][0];
    expect(call).toMatchObject({ formats: ["vertical", "landscape"], monthlyLimit: 60, authUserId: "user" });
    expect(call.variables).toMatchObject({ customerName: "Amani Hardware Ltd", contactName: "Wanjiku Mwangi", contactDetail: "sales@example.test" });
  });

  it("explains a used allowance", async () => {
    mocks.create.mockResolvedValueOnce([{ format: "vertical", outcome: "quota", message: "This month's video allowance is used." }]);
    const response = await POST(post({ formats: ["vertical"] }), params);
    expect(response.status).toBe(429);
    expect((await response.json()).error).toContain("allowance");
  });

  it("lists videos for readers", async () => {
    mocks.list.mockResolvedValueOnce([{ format: "vertical", status: "ready", message: null, updatedAt: "2026-10-21T00:00:00.000Z" }]);
    const response = await GET(new Request("https://example.test/api/runs/x/videos"), params);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ enabled: true, videos: [{ format: "vertical", status: "ready" }] });
  });
});
