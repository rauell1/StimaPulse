import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ send: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ NEON_AUTH_BASE_URL: "https://auth.example/neondb/auth" }) }));
vi.mock("@/lib/email/client", () => ({ sendEmail: mocks.send }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: mocks.error } }));
import { POST } from "./route";
let keys: { publicKey: KeyObject; privateKey: KeyObject };
let kid: string;
let clockTick = 0;
let fetchMock: ReturnType<typeof vi.fn>;
function event(kind = "send.otp", type = "email-verification") {
  return { event_id: crypto.randomUUID(), event_type: kind, context: { project_name: "energymonitoringdashboard" }, user: { email: "member@example.com" }, event_data: { expires_at: new Date(Date.now() + 600_000).toISOString(), ...(kind === "send.otp" ? { otp_code: "123456", otp_type: type } : { link_type: type, link_url: "https://auth.example/neondb/auth/reset?token=private" }) } };
}
function request(payload = event()) {
  const body = JSON.stringify(payload); const timestamp = String(Date.now());
  const header = Buffer.from(JSON.stringify({ alg: "EdDSA", kid })).toString("base64url");
  const input = `${header}.${Buffer.from(`${timestamp}.${Buffer.from(body).toString("base64url")}`).toString("base64url")}`;
  const signature = sign(null, Buffer.from(input), keys.privateKey).toString("base64url");
  return new Request("https://app.example/api/webhooks/neon-auth", { method: "POST", body, headers: { "x-neon-signature": `${header}..${signature}`, "x-neon-signature-kid": kid, "x-neon-timestamp": timestamp, "x-neon-event-id": payload.event_id, "x-neon-event-type": payload.event_type } });
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date(1_791_684_000_000 + ++clockTick * 60_000));
  vi.stubEnv("APP_BASE_URL", "https://app.example");
  keys = generateKeyPairSync("ed25519"); kid = crypto.randomUUID();
  fetchMock = vi.fn().mockImplementation(() => Response.json({ keys: [{ kty: "RSA", kid: "other" }, { ...keys.publicKey.export({ format: "jwk" }), kid }] }));
  vi.stubGlobal("fetch", fetchMock); mocks.send.mockReset().mockResolvedValue({ status: "sent", id: "provider-id" }); mocks.error.mockReset();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("signed StimaPulse authentication email webhook", () => {
  it.each(["sign-in", "email-verification", "forget-password"])("delivers branded %s OTP messages", async type => {
    expect((await POST(request(event("send.otp", type)))).status).toBe(200);
    const input = mocks.send.mock.calls[0][0];
    expect(input.subject).toContain("StimaPulse"); expect(input.html).toContain('src="cid:stimapulse-s-logo"');
    expect(input.html).not.toContain("energymonitoringdashboard"); expect(input.text).toContain("123456");
    expect(input.deliveryMode).toBe("auth-webhook");
    expect(fetchMock.mock.calls[0][0]).toBe("https://auth.example/neondb/auth/.well-known/jwks.json");
  });
  it.each(["sign-in", "email-verification", "forget-password"])("delivers branded %s magic links", async type => {
    expect((await POST(request(event("send.magic_link", type)))).status).toBe(200);
    expect(mocks.send.mock.calls[0][0].html).toContain("https://auth.example/neondb/auth/reset?token=private");
  });
  it("uses the same provider idempotency key for concurrent retries", async () => {
    const payload = event(); await Promise.all([POST(request(payload)), POST(request(payload))]);
    expect(mocks.send.mock.calls.map(([input]) => input.idempotencyKey)).toEqual([`neon-auth-email/${payload.event_id}`, `neon-auth-email/${payload.event_id}`]);
  });
  it("rejects unsigned, tampered and stale events without sending email", async () => {
    expect((await POST(new Request("https://app.example", { method: "POST", body: "{}" }))).status).toBe(401);
    const signed = request(); const body = (await signed.text()).replace("123456", "654321");
    expect((await POST(new Request(signed.url, { method: "POST", headers: signed.headers, body }))).status).toBe(401);
    const stale = request(); stale.headers.set("x-neon-timestamp", String(Date.now() - 600_000));
    expect((await POST(stale)).status).toBe(401); expect(mocks.send).not.toHaveBeenCalled();
  });
  it("rejects event header substitution and off-origin links", async () => {
    const swapped = request(); swapped.headers.set("x-neon-event-id", crypto.randomUUID());
    expect((await POST(swapped)).status).toBe(401);
    const payload = event("send.magic_link"); Object.assign(payload.event_data, { link_url: "https://attacker.example/reset" });
    expect((await POST(request(payload))).status).toBe(400); expect(mocks.send).not.toHaveBeenCalled();
  });
  it("never sends expired codes or accepts oversized bodies", async () => {
    const payload = event(); payload.event_data.expires_at = new Date(Date.now() - 1).toISOString();
    expect((await POST(request(payload))).status).toBe(200);
    expect((await POST(new Request("https://app.example", { method: "POST", body: "x".repeat(32_769) }))).status).toBe(413);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("reports provider failure without logging codes, links or email addresses", async () => {
    mocks.send.mockRejectedValue(new Error("123456 member@example.com token=private"));
    const response = await POST(request()); expect(response.status).toBe(503);
    expect(JSON.stringify(mocks.error.mock.calls)).not.toMatch(/123456|member@example.com|token=private/);
  });
  it("does not claim delivery when sending was skipped", async () => {
    mocks.send.mockResolvedValue({ status: "skipped" }); expect((await POST(request())).status).toBe(503);
  });
});


it("rejects future timestamps and unsupported signing algorithms", async () => {
  const future = request(); future.headers.set("x-neon-timestamp", String(Date.now() + 600_000));
  expect((await POST(future)).status).toBe(401);
  const wrong = request();
  const signature = wrong.headers.get("x-neon-signature")!.split(".");
  signature[0] = Buffer.from(JSON.stringify({ alg: "HS256", kid })).toString("base64url");
  wrong.headers.set("x-neon-signature", signature.join("."));
  expect((await POST(wrong)).status).toBe(401); expect(mocks.send).not.toHaveBeenCalled();
});

it("reports trusted-key retrieval failures and never accepts another key", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  expect((await POST(request())).status).toBe(503);
  vi.advanceTimersByTime(5_001);
  fetchMock.mockImplementation(() => Response.json({ keys: [] }));
  expect((await POST(request())).status).toBe(401); expect(mocks.send).not.toHaveBeenCalled();
});


it("coalesces concurrent JWKS lookups and throttles unknown key refreshes", async () => {
  const payload = event(); await Promise.all([POST(request(payload)), POST(request(payload))]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  for (let attempt = 0; attempt < 5; attempt++) {
    kid = crypto.randomUUID();
    expect((await POST(request())).status).toBe(503);
  }
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
