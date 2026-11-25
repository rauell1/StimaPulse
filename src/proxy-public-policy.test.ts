import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth-sdk", () => ({ authSdk: { middleware: () => async () => new Response(null, { status: 307 }) } }));
vi.mock("@/lib/observability/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import proxy from "@/proxy";

const policyFor = async (url: string) => {
  const response = await proxy(new NextRequest(url));
  return response.headers.get("Content-Security-Policy") ?? "";
};

describe("proxy CSP choice", () => {
  it("gives public marketing pages the fixed policy so they can be cached", async () => {
    for (const path of ["/", "/pricing", "/solar/nairobi", "/articles/solar-sizing"]) {
      const policy = await policyFor(`https://stimapulse.com${path}`);
      expect(policy).toContain("'unsafe-inline' https://www.googletagmanager.com");
      expect(policy).not.toContain("nonce-");
    }
  });

  it("keeps the per-request nonce on sign-in and invitation pages", async () => {
    for (const path of ["/auth/sign-in", "/team-invitation"]) {
      expect(await policyFor(`https://stimapulse.com${path}`)).toMatch(/'nonce-[^']+' 'strict-dynamic'/);
    }
  });

  it("keeps the per-request nonce on signed-in exchange pages", async () => {
    for (const path of ["/exchange", "/exchange/rfq/abc123"]) {
      expect(await policyFor(`https://stimapulse.com${path}`)).toMatch(/'nonce-[^']+' 'strict-dynamic'/);
    }
  });

  it("marks non-canonical worker/preview hosts noindex without affecting stimapulse.com", async () => {
    const canonicalRes = await proxy(new NextRequest("https://stimapulse.com/"));
    expect(canonicalRes.headers.get("X-Robots-Tag")).toBeNull();

    const workerRes = await proxy(new NextRequest("https://stimapulse.example.workers.dev/"));
    expect(workerRes.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("fast-returns 404 for WordPress and script scanner probes without redirecting to sign-in", async () => {
    for (const url of [
      "https://app.stimapulse.com/wp-login.php",
      "https://app.stimapulse.com/xmlrpc.php",
      "https://stimapulse.com/wp-admin/install.php",
      "https://app.stimapulse.com/.env",
    ]) {
      const res = await proxy(new NextRequest(url));
      expect(res.status, url).toBe(404);
      expect(res.headers.get("location")).toBeNull();
    }
  });
});
