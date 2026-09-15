import { describe, expect, it } from "vitest";
import { resolveModel } from "./nvidia";

describe("resolveModel", () => {
  it("resolves to the pinned meta/llama-3.3-70b-instruct model via the gateway", () => {
    const model = resolveModel();
    expect(typeof model).toBe("object");
    expect((model as { modelId: string }).modelId).toBe("meta/llama-3.3-70b-instruct");
  });
});
