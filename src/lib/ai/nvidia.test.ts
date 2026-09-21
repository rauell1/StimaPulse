import { describe, expect, it } from "vitest";
import { parseKeys, resolveModel } from "./nvidia";

describe("parseKeys", () => {
  it("returns an empty list when unset", () => {
    expect(parseKeys(undefined)).toEqual([]);
    expect(parseKeys("")).toEqual([]);
  });

  it("splits comma, newline, and space separated lists with quotes and trims", () => {
    expect(parseKeys('k1, k2 , "k3"\nk4; k5')).toEqual(["k1", "k2", "k3", "k4", "k5"]);
  });

  it("drops empty entries and deduplicates stray keys", () => {
    expect(parseKeys("k1,,k2, k1, ,")).toEqual(["k1", "k2"]);
  });
});

describe("resolveModel", () => {
  it("resolves to the pinned nvidia/nemotron-3.5-lightning-30b-a3b model via NVIDIA", () => {
    process.env.NEON_AUTH_BASE_URL = process.env.NEON_AUTH_BASE_URL || "https://example.neonauth.com";
    process.env.NEON_AUTH_COOKIE_SECRET = process.env.NEON_AUTH_COOKIE_SECRET || "a".repeat(32);
    process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://user:pass@localhost:5432/db";
    const model = resolveModel();
    expect(typeof model).toBe("object");
    expect((model as { modelId: string }).modelId).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
  });
});
