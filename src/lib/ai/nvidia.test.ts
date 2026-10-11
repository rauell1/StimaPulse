import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ NVIDIA_API_KEY: "test-key" }) }));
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
  it("resolves to the pinned meta/llama-3.2-11b-vision-instruct model via NVIDIA", () => {
    const model = resolveModel();
    expect(typeof model).toBe("object");
    expect((model as { modelId: string }).modelId).toBe("meta/llama-3.2-11b-vision-instruct");
  });
});
