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
  it("proxy matcher protects both /workspace root and subpaths", () => {
    expect(proxyConfig.matcher).toContain("/workspace");
    expect(proxyConfig.matcher).toContain("/workspace/:path*");
  });

  it("auth instance is configured with sameSite lax for top-level navigation cookie propagation", () => {
    const authFilePath = path.join(process.cwd(), "src/lib/auth.ts");
    const content = fs.readFileSync(authFilePath, "utf8");
    expect(content).toContain('sameSite: "lax"');
  });
});
