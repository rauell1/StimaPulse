import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@/lib/auth", () => ({
  auth: {
    middleware: () => vi.fn(),
    handler: () => ({}),
  },
}));

import { config as proxyConfig } from "@/proxy";

describe("Authentication proxy and cookie propagation regression tests", () => {
  it("proxy matcher applies CSP to pages while workspace auth remains explicitly scoped", () => {
    expect(proxyConfig.matcher).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: expect.stringContaining("_next/static") }),
    ]));
    const proxyFile = fs.readFileSync(path.join(process.cwd(), "src/proxy.ts"), "utf8");
    expect(proxyFile).toContain('request.nextUrl.pathname === "/workspace"');
    expect(proxyFile).toContain('request.nextUrl.pathname.startsWith("/workspace/")');
  });

  it("auth instance is configured with sameSite lax for top-level navigation cookie propagation", () => {
    const authFilePath = path.join(process.cwd(), "src/lib/auth.ts");
    const content = fs.readFileSync(authFilePath, "utf8");
    expect(content).toContain('sameSite: "lax"');
  });

  it("authentication forms do not use javascript URL actions blocked by React", () => {
    for (const relativePath of [
      "src/features/authentication/components/auth-form.tsx",
      "src/features/authentication/components/recovery-form.tsx",
    ]) {
      const content = fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
      expect(content).not.toContain("javascript:void(0)");
      expect(content).not.toMatch(/action=["']javascript:/i);
    }
  });

  it("does not enable experimental SRI or override Next static asset caching", () => {
    const configPath = path.join(process.cwd(), "next.config.ts");
    const content = fs.readFileSync(configPath, "utf8");
    expect(content).not.toMatch(/sri\s*:/);
    expect(content).not.toContain('source: "/_next/static/(.*)"');
  });
});
