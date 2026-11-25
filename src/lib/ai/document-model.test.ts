import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ env: vi.fn(), provider: vi.fn(), model: vi.fn() }));
vi.mock("@/lib/config/env", () => ({ serverEnv: mocks.env }));
vi.mock("@ai-sdk/openai-compatible", () => ({ createOpenAICompatible: mocks.provider }));
import { DEFAULT_HEAVY_MODEL, DEFAULT_LIGHT_MODEL, resolveDocumentModel, resolveModel, resolveHeavyModel } from "./nvidia";
const fakeModel = (modelId: string) => ({ specificationVersion: "v4", provider: "nvidia", modelId, supportedUrls: {}, doGenerate: vi.fn(), doStream: vi.fn() });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.model.mockImplementation(fakeModel);
  mocks.provider.mockReturnValue(mocks.model);
  mocks.env.mockReturnValue({
    NVIDIA_API_KEY: "chat-key", NVIDIA_HEAVY_API_KEY: "heavy-key",
  });
});
it("reads documents on the heavy key and NVIDIA's endpoint, heavy model first, then light", () => {
  resolveDocumentModel();
  expect(mocks.provider).toHaveBeenCalledWith({ name: "nvidia-document", apiKey: "heavy-key", baseURL: "https://integrate.api.nvidia.com/v1", includeUsage: true });
  expect(mocks.model.mock.calls.map((call) => call[0])).toEqual([DEFAULT_HEAVY_MODEL, DEFAULT_LIGHT_MODEL]);
});
it("reads documents on the chat key when no heavy key is set, and fails closed with no key", () => {
  mocks.env.mockReturnValue({ NVIDIA_API_KEY: "chat-key" });
  resolveDocumentModel();
  expect(mocks.provider).toHaveBeenCalledWith(expect.objectContaining({ name: "nvidia-document", apiKey: "chat-key" }));
  mocks.env.mockReturnValue({});
  expect(() => resolveDocumentModel()).toThrow("NVIDIA_API_KEY is required");
});
it("keeps chat and heavy credentials separate, each starting on its own tier", () => {
  resolveModel();
  resolveHeavyModel();
  expect(mocks.provider).toHaveBeenNthCalledWith(1, { name: "nvidia", apiKey: "chat-key", baseURL: "https://integrate.api.nvidia.com/v1", includeUsage: true });
  expect(mocks.provider).toHaveBeenNthCalledWith(2, { name: "nvidia-heavy", apiKey: "heavy-key", baseURL: "https://integrate.api.nvidia.com/v1", includeUsage: true });
  expect(mocks.model.mock.calls.map((call) => call[0])).toEqual([DEFAULT_LIGHT_MODEL, DEFAULT_HEAVY_MODEL, DEFAULT_HEAVY_MODEL, DEFAULT_LIGHT_MODEL]);
});
it("uses slot 1, else the slot 2 spare, and never a third model", () => {
  mocks.env.mockReturnValue({ NVIDIA_API_KEY: "chat", AI_MODEL_LIGHT1: "live/light", AI_MODEL_HEAVY2: "spare/heavy" });
  resolveModel(); resolveHeavyModel();
  expect(mocks.model.mock.calls.map((call) => call[0])).toEqual(["live/light", "spare/heavy", "spare/heavy", "live/light"]);
});
