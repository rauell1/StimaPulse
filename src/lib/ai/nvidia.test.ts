import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ NVIDIA_API_KEY: "test-key" }) }));
import { DEFAULT_LIGHT_MODEL, parseKeys, resolveModel, tierKeys } from "./nvidia";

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
  it("starts the chat on the light model", () => {
    const model = resolveModel();
    expect(typeof model).toBe("object");
    expect((model as { modelId: string }).modelId).toBe(DEFAULT_LIGHT_MODEL);
  });
});

describe("tierKeys", () => {
  type Env = Parameters<typeof tierKeys>[1];
  it("tries the tier's own key first, then the other tier's, then the older names", async () => {
    const env = { NVIDIA_API_KEY1: "heavy", NVIDIA_API_KEY2: "light", NVIDIA_API_KEY: "old-light", NVIDIA_HEAVY_API_KEY: "old-heavy" } as unknown as Env;
    expect(tierKeys("heavy", env)).toEqual(["heavy", "old-heavy", "light", "old-light"]);
    expect(tierKeys("light", env)).toEqual(["light", "old-light", "heavy", "old-heavy"]);
  });
  it("works with only the older single key", () => {
    const env = { NVIDIA_API_KEY: "only" } as unknown as Env;
    expect(tierKeys("heavy", env)).toEqual(["only"]);
    expect(tierKeys("light", env)).toEqual(["only"]);
  });
});
