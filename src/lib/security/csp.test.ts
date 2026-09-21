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
