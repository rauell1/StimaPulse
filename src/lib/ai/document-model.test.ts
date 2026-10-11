import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ env: vi.fn(), provider: vi.fn(), model: vi.fn() }));
vi.mock("@/lib/config/env", () => ({ serverEnv: mocks.env }));
vi.mock("@ai-sdk/openai-compatible", () => ({ createOpenAICompatible: mocks.provider }));
import { resolveDocumentModel, resolveModel, resolveHeavyModel } from "./nvidia";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.provider.mockReturnValue(mocks.model);
  mocks.env.mockReturnValue({
    NVIDIA_API_KEY: "chat-key", NVIDIA_HEAVY_API_KEY: "heavy-key",
    NVIDIA_DOCUMENT_API_KEY: "document-key",
    NVIDIA_DOCUMENT_MODEL: "openai/gpt-oss-20b",
    NVIDIA_DOCUMENT_BASE_URL: "https://integrate.api.nvidia.com/v1",
  });
});
it("uses the dedicated document key, model and endpoint", () => {
  resolveDocumentModel();
  expect(mocks.provider).toHaveBeenCalledWith({ name: "nvidia-document", apiKey: "document-key", baseURL: "https://integrate.api.nvidia.com/v1", includeUsage: true });
  expect(mocks.model).toHaveBeenCalledWith("openai/gpt-oss-20b");
});
it("does not borrow chat credentials when the document key is absent", () => {
  mocks.env.mockReturnValue({ NVIDIA_API_KEY: "chat-key" });
  expect(() => resolveDocumentModel()).toThrow("NVIDIA_DOCUMENT_API_KEY");
  expect(mocks.provider).not.toHaveBeenCalled();
});
it("uses the dedicated chat model while keeping heavy credentials separate", () => {
  resolveModel();
  resolveHeavyModel();
  expect(mocks.provider).toHaveBeenNthCalledWith(1, { name: "nvidia", apiKey: "chat-key", baseURL: "https://integrate.api.nvidia.com/v1", includeUsage: true });
  expect(mocks.provider).toHaveBeenNthCalledWith(2, { name: "nvidia-heavy", apiKey: "heavy-key", baseURL: "https://integrate.api.nvidia.com/v1", includeUsage: true });
  expect(mocks.model).toHaveBeenNthCalledWith(1, "meta/llama-3.2-11b-vision-instruct");
  expect(mocks.model).toHaveBeenNthCalledWith(2, "meta/llama-3.2-90b-vision-instruct");
});
it("preserves document-only chat installations", () => {
  mocks.env.mockReturnValue({ NVIDIA_DOCUMENT_API_KEY: "doc", NVIDIA_DOCUMENT_MODEL: "openai/gpt-oss-20b", NVIDIA_DOCUMENT_BASE_URL: "https://integrate.api.nvidia.com/v1" });
  resolveModel();
  expect(mocks.model).toHaveBeenCalledWith("openai/gpt-oss-20b");
});
it("honors explicit light and heavy models without switching to document credentials", () => {
  mocks.env.mockReturnValue({ NVIDIA_API_KEY: "chat", NVIDIA_CHAT_MODEL: "meta/llama-3.2-11b-vision-instruct", NVIDIA_HEAVY_MODEL: "meta/llama-3.2-90b-vision-instruct" });
  resolveModel(); resolveHeavyModel();
  expect(mocks.model.mock.calls.map(call => call[0])).toEqual(["meta/llama-3.2-11b-vision-instruct", "meta/llama-3.2-90b-vision-instruct"]);
});
