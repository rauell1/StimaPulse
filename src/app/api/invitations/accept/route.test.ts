import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ consume: vi.fn(), post: vi.fn(), limit: vi.fn(), legal: vi.fn(), record: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { handler: () => ({ POST: mocks.post }) } }));
vi.mock("@/features/access-invitations/service", () => ({ consumeInvitation: mocks.consume }));
vi.mock("@/lib/security/rate-limit", () => ({
  signUpRateLimiter: { check: mocks.limit }, getClientIp: () => "test-ip", rateLimitKey: (a: string) => a,
  rateLimitUnavailableResponse: () => new Response(null, { status: 503 }), tooManyRequestsResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/features/legal/service", () => ({ validateLegalAcceptance: mocks.legal, recordSignupAcceptance: mocks.record, LegalAcceptanceError: class extends Error {} }));
import { POST } from "./route";
const payload = { email: "INVITED@example.com", name: "Test User", password: "test-password-123", token: "a".repeat(64), callbackURL: "https://evil.example", role: "admin", emailVerified: true };
function request(body: unknown = payload, origin = "https://app.example") {
  return new Request("https://app.example/api/invitations/accept", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
beforeEach(() => { vi.resetAllMocks(); mocks.limit.mockResolvedValue({ allowed: true }); mocks.legal.mockReturnValue({ hash: "manifest" }); mocks.consume.mockResolvedValue(true); mocks.post.mockResolvedValue(new Response(JSON.stringify({ user: { id: "test-user" } }), { headers: { "Set-Cookie": "session=test; HttpOnly; Secure" } })); });
it("allows only email-bound redemption and forwards canonical signup with session cookies intact", async () => {
  const result = await POST(request());
  expect(result.status).toBe(200);
  expect(result.headers.get("set-cookie")).toContain("session=test");
  expect(result.headers.get("cache-control")).toBe("no-store");
  expect(mocks.consume).toHaveBeenCalledWith(payload.token, "invited@example.com");
  const [forwarded, context] = mocks.post.mock.calls[0];
  expect(forwarded.url).toBe("https://app.example/api/auth/sign-up/email");
  expect(await forwarded.json()).toEqual({ name: payload.name, email: "invited@example.com", password: payload.password, callbackURL: "https://app.example/workspace" });
  expect(context).toEqual({ params: { path: ["sign-up", "email"] } });
});
it("rejects invalid, expired, used and wrong-email invitations before reaching Auth", async () => {
  mocks.consume.mockResolvedValue(false);
  expect((await POST(request())).status).toBe(403);
  expect(mocks.post).not.toHaveBeenCalled();
});
it("rejects cross-origin submissions and bad passwords without consuming an invitation", async () => {
  expect((await POST(request(payload, "https://evil.example"))).status).toBe(403);
  expect((await POST(request({ ...payload, password: "x" }))).status).toBe(400);
  expect(mocks.consume).not.toHaveBeenCalled();
});
it("fails closed when rate limiting is unavailable or exceeded", async () => {
  mocks.limit.mockResolvedValue({ available: false });
  expect((await POST(request())).status).toBe(503);
  mocks.limit.mockResolvedValue({ allowed: false });
  expect((await POST(request())).status).toBe(429);
  expect(mocks.consume).not.toHaveBeenCalled();
});
it("never returns provider error content or retries signup after an uncertain failure", async () => {
  mocks.post.mockResolvedValue(new Response("internal provider detail", { status: 500 }));
  const result = await POST(request());
  expect(result.status).toBe(400);
  expect(await result.text()).not.toContain("internal provider detail");
  expect(mocks.post).toHaveBeenCalledTimes(1);
});

it("rejects oversized signup bodies without consuming a token", async () => {
  expect((await POST(request({ ...payload, name: "x".repeat(5000) }))).status).toBe(413);
  expect(mocks.consume).not.toHaveBeenCalled();
});

it("does not consume an invitation or contact Auth when legal validation fails", async () => {
  mocks.legal.mockImplementation(() => { throw new Error("unavailable"); });
  expect((await POST(request())).status).toBe(503); expect(mocks.consume).not.toHaveBeenCalled(); expect(mocks.post).not.toHaveBeenCalled();
});
it("preserves the one-time token and does not create a receipt on provider failure", async () => {
  mocks.post.mockResolvedValue(new Response("failure", {status:400}));
  await POST(request()); expect(mocks.record).not.toHaveBeenCalled();
});
