import { expect, it, vi } from "vitest";
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ AI_MODEL: "configured-but-not-authorized" }) }));
import { resolveModel, resolveHeavyModel, resolveDocumentModel } from "./nvidia";
it("never falls back to a paid model when NVIDIA credentials are unavailable", () => {
  expect(() => resolveModel()).toThrow("paid gateway fallback is disabled");
  expect(() => resolveHeavyModel()).toThrow("paid gateway fallback is disabled");
  expect(() => resolveDocumentModel()).toThrow("NVIDIA_DOCUMENT_API_KEY is required");
});
