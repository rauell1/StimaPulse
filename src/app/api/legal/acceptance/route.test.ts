import { beforeEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), limit: vi.fn(), values: vi.fn(), rows: vi.fn(), configuration: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/lib/security/rate-limit", () => ({ apiRateLimiter: { check: mocks.limit }, rateLimitUnavailableResponse: () => Response.json({}, { status: 503 }), tooManyRequestsResponse: () => Response.json({}, { status: 429 }) }));
vi.mock("@/features/legal/operator", () => ({ legalOperatorConfiguration: mocks.configuration }));
vi.mock("@/db", () => ({ db: () => ({ insert: () => ({ values: mocks.values }), select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: mocks.rows }) }) }) }) }) }));
import { legalManifest } from "@/features/legal/manifest";
import { POST, GET } from "./route";
const operator = { type: "individual" as const, name: "Example founder", address: "Correspondence address", email: "privacy@example.com" };
const manifest = legalManifest(operator);
const payload = { manifestHash: manifest.hash, termsAccepted: true, privacyAcknowledged: true };
const request = (body: unknown = payload, origin = "https://example.test") => new Request("https://example.test/api/legal/acceptance", { method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
beforeEach(() => {
  vi.clearAllMocks(); mocks.session.mockResolvedValue({ data: { user: { id: "authenticated-user", emailVerified: true } } });
  mocks.limit.mockResolvedValue({ available: true, allowed: true }); mocks.configuration.mockReturnValue({ operator });
  mocks.rows.mockResolvedValue([]); mocks.values.mockReturnValue({ returning: async () => [{ createdAt: "2026-10-12T00:00:00Z" }] });
});
it("rejects cross-origin submissions and unauthenticated requests", async () => {
  expect((await POST(request(payload, "https://attacker.test"))).status).toBe(403); expect(mocks.session).not.toHaveBeenCalled();
  mocks.session.mockResolvedValue({ data: null }); expect((await POST(request())).status).toBe(401);
});
it("requires explicit current acceptance and rejects forged ownership", async () => {
  expect((await POST(request({ ...payload, termsAccepted: false }))).status).toBe(400);
  expect((await POST(request({ ...payload, authUserId: "other-user" }))).status).toBe(400);
  expect((await POST(request({ ...payload, manifestHash: "0".repeat(64) }))).status).toBe(409);
  expect(mocks.values).not.toHaveBeenCalled();
});
it("records authenticated identity and versions without analytics/marketing opt-in", async () => {
  const response = await POST(request()); expect(response.status).toBe(200);
  expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({ authUserId: "authenticated-user", action: "legal.terms.accepted", metadata: expect.objectContaining({ manifestHash: manifest.hash, documents: manifest.documents, operator, termsAccepted: true }) }));
  expect(mocks.values.mock.calls[0][0].metadata).not.toHaveProperty("categories");
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("never reports a successful receipt when persistence or rate protection fails", async () => {
  mocks.values.mockImplementation(() => { throw new Error("Database unavailable"); }); expect((await POST(request())).status).toBe(503);
  mocks.limit.mockResolvedValue({ available: false }); expect((await POST(request())).status).toBe(503);
});
it("reads only this identity and requires re-review after operator changes", async () => {
  mocks.rows.mockResolvedValue([{ metadata: { manifestHash: "old-manifest" }, createdAt: "old" }]);
  const response = await GET(); expect((await response.json()).accepted).toBe(false); expect(response.headers.get("cache-control")).toContain("no-store");
});
it("refuses receipts with incomplete operator configuration and makes retries idempotent", async () => {
  mocks.configuration.mockReturnValue({ operator: null }); expect((await POST(request())).status).toBe(503);
  mocks.configuration.mockReturnValue({ operator }); mocks.rows.mockResolvedValue([{ metadata: { manifestHash: manifest.hash }, createdAt: "existing" }]);
  expect((await POST(request())).status).toBe(200); expect(mocks.values).not.toHaveBeenCalled();
});
