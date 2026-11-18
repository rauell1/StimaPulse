import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy } from "./csp";

describe("buildContentSecurityPolicy", () => {
  it("uses a strict nonce for scripts without unsafe-inline", () => {
    const policy = buildContentSecurityPolicy("abc123", false);
    expect(policy).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(policy.match(/script-src[^;]+/)?.[0]).not.toContain("unsafe-inline");
    expect(policy).toContain("frame-ancestors 'none'");
  });

  it("allows eval only during development", () => {
    expect(buildContentSecurityPolicy("x", true)).toContain("unsafe-eval");
    expect(buildContentSecurityPolicy("x", false)).not.toContain("unsafe-eval");
  });

  it("permits service worker and web app manifest loading", () => {
    const policy = buildContentSecurityPolicy("test-nonce", false);
    expect(policy).toContain("worker-src 'self' blob:");
    expect(policy).toContain("manifest-src 'self'");
  });
});

it.each([false, true])("allows only the Blob upload API, Google Analytics and Meta Pixel as external connections, and Studio map tiles as images (dev=%s)", (isDevelopment) => {
  const policy = buildContentSecurityPolicy("upload-test", isDevelopment);
  const connect = policy.split("; ").find((directive) => directive.startsWith("connect-src "));
  expect(connect?.split(" ")).toEqual([
    "connect-src",
    "'self'",
    "https://vercel.com/api/blob",
    "https://vercel.com/api/blob/",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://*.googletagmanager.com",
    "https://www.facebook.com",
  ]);
  const img = policy.split("; ").find((directive) => directive.startsWith("img-src "));
  expect(img?.split(" ")).toEqual(["img-src", "'self'", "blob:", "data:", "https://*.google-analytics.com", "https://*.googletagmanager.com", "https://www.facebook.com", "https://server.arcgisonline.com", "https://tile.openstreetmap.org"]);
  expect(policy).toContain("default-src 'self'");
  expect(policy).toContain("object-src 'none'");
});


describe("buildPublicContentSecurityPolicy", () => {
  it("allows the site's inline bootstrap and the analytics hosts, with no nonce", async () => {
    const { buildPublicContentSecurityPolicy } = await import("./csp");
    const policy = buildPublicContentSecurityPolicy(false);
    const script = policy.split("; ").find((directive) => directive.startsWith("script-src "));
    expect(script).toBe("script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net https://static.cloudflareinsights.com");
    expect(policy).not.toContain("nonce-");
    expect(policy).toContain("https://cloudflareinsights.com");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(buildPublicContentSecurityPolicy(true)).toContain("unsafe-eval");
  });
});
