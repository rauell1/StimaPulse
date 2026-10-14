import { afterEach, describe, expect, it, vi } from "vitest";
import { checkDeliveryServices } from "./service-health";
const env = { RESEND_API_KEY: "email-secret", EMAIL_FROM: "StimaPulse <hello@example.com>", UPSTASH_REDIS_REST_URL: "https://redis.example.test", UPSTASH_REDIS_REST_TOKEN: "redis-secret", QSTASH_TOKEN: "queue-secret", QSTASH_CURRENT_SIGNING_KEY: "current", QSTASH_NEXT_SIGNING_KEY: "next" };
afterEach(() => vi.unstubAllGlobals());
describe("live service checks", () => {
  it("checks authenticated read-only APIs and reports success", async () => {
    const fetcher = vi.fn(async (url: string) => Response.json(url.includes("resend") ? { data: [{ name: "example.com", status: "verified" }] } : url.includes("/ping") ? { result: "PONG" } : []));
    vi.stubGlobal("fetch", fetcher);
    expect((await checkDeliveryServices(env)).map(c => c.status)).toEqual(["ok", "ok", "ok"]);
    expect(fetcher).toHaveBeenCalledTimes(3);
    for (const [, options] of fetcher.mock.calls as unknown as [string, RequestInit][]) {
      expect(options.cache).toBe("no-store");
      expect(options.method).toBeUndefined();
      expect(options.signal).toBeDefined();
    }
  });
  it("uses the configured regional endpoint without publishing jobs", async () => {
    const fetcher = vi.fn(async (url: string) => Response.json(url.includes("resend") ? { data: [{ name: "example.com", status: "verified" }] } : url.includes("/ping") ? { result: "PONG" } : []));
    vi.stubGlobal("fetch", fetcher);
    const results = await checkDeliveryServices({ ...env, QSTASH_URL: "https://qstash-us-east-1.upstash.io/" });
    expect(results[2].status).toBe("ok");
    expect(fetcher.mock.calls.map(([url]) => url)).toContain("https://qstash-us-east-1.upstash.io/v2/schedules");
    expect(fetcher.mock.calls.map(([url]) => url)).not.toContain("https://qstash.upstash.io/v2/schedules");
  });
  it("does not mark rejected credentials, unverified domains or malformed responses OK", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("resend") ? Response.json({ data: [{ name: "example.com", status: "pending" }] }) : url.includes("/ping") ? Response.json({ error: "bad token" }, { status: 401 }) : Response.json({ unexpected: true })));
    const results = await checkDeliveryServices(env);
    expect(results.every(c => c.status === "error")).toBe(true);
    expect(JSON.stringify(results)).not.toContain("secret");
  });
  it("accepts a sending-only Resend key but not other rejections", async () => {
    const restricted = { statusCode: 401, name: "restricted_api_key", message: "This API key is restricted to only send emails" };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("resend") ? Response.json(restricted, { status: 401 }) : url.includes("/ping") ? Response.json({ result: "PONG" }) : Response.json([])));
    const [resend] = await checkDeliveryServices(env);
    expect(resend.status).toBe("ok");
    expect(resend.details).toContain("Sending-only API key");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ statusCode: 401, name: "validation_error" }, { status: 401 })));
    expect((await checkDeliveryServices(env))[0].status).toBe("error");
  });
  it("handles unavailable providers without throwing or leaking their errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("secret")));
    expect((await checkDeliveryServices(env)).every(c => c.status === "error")).toBe(true);
  });
  it("reports missing settings without making requests", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect((await checkDeliveryServices({})).every(c => c.status === "error")).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
