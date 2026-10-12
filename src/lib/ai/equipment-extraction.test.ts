import { createHash } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), text: vi.fn(), destroy: vi.fn(), generate: vi.fn(), reserve: vi.fn(), settle: vi.fn(), record: vi.fn() }));
vi.mock("@vercel/blob", () => ({ get: mocks.get }));
vi.mock("pdf-parse", () => ({ PDFParse: class { getText = mocks.text; destroy = mocks.destroy; } }));
vi.mock("ai", () => ({ generateText: mocks.generate, tool: (value: unknown) => value }));
vi.mock("./nvidia", () => ({ resolveDocumentModel: () => "configured-document-model", documentModelName: () => "configured-document-model" }));
vi.mock("./usage-evidence", () => ({ recordAiResponse: mocks.record }));
vi.mock("@/lib/security/ai-budget", () => ({ reserveAiBudget: mocks.reserve, settleAiBudget: mocks.settle }));
import { extractEquipment } from "./equipment-extraction";
const input = { objectKey: "private.pdf", sha256: createHash("sha256").update("pdf").digest("hex"), organizationId: "org", kind: "panel" as const, brand: "External", model: "P500" };
beforeEach(() => {
  vi.resetAllMocks(); mocks.get.mockResolvedValue({ statusCode: 200, stream: new Response("pdf").body });
  mocks.text.mockResolvedValue({ text: "External P500 Rated power 500 W", pages: [{ num: 1, text: "External P500 Rated power 500 W" }] });
  mocks.reserve.mockResolvedValue({ id: "reservation" });
  mocks.generate.mockResolvedValue({ usage: { inputTokens: 100, outputTokens: 20 }, response: { modelId: "actual-model" }, toolCalls: [{ toolName: "submit_specifications", input: { suggestions: [{ key: "watts", value: "500", unit: "W", page: 1, quote: "Rated power 500 W" }], warnings: [] } }] });
});
it("uses dedicated configuration, reserves quota and records the actual model", async () => {
  const result = await extractEquipment(input); expect(result.suggestions[0].value).toBe("500");
  expect(mocks.reserve).toHaveBeenCalledWith("org", expect.any(Number), 4096);
  expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({ model: "configured-document-model", maxRetries: 0, toolChoice: { type: "tool", toolName: "submit_specifications" } }));
  expect(mocks.record).toHaveBeenCalledWith(expect.objectContaining({ configuredModel: "configured-document-model", actualModel: "actual-model", workload: "document" }));
  expect(mocks.settle).toHaveBeenCalledOnce(); expect(mocks.destroy).toHaveBeenCalledOnce();
});
it("never sends changed or unreadable PDFs to NVIDIA", async () => {
  await expect(extractEquipment({ ...input, sha256: "bad" })).rejects.toThrow("changed after security scanning"); expect(mocks.text).not.toHaveBeenCalled();
  mocks.get.mockResolvedValue({ statusCode: 200, stream: new Response("pdf").body }); mocks.text.mockResolvedValue({ text: "" });
  await expect(extractEquipment(input)).rejects.toThrow("OCR"); expect(mocks.generate).not.toHaveBeenCalled();
});
it("blocks oversized text and quota exhaustion before calling the provider", async () => {
  mocks.text.mockResolvedValue({ text: "a".repeat(300001) }); await expect(extractEquipment(input)).rejects.toThrow("text limit");
  mocks.get.mockResolvedValue({ statusCode: 200, stream: new Response("pdf").body }); mocks.text.mockResolvedValue({ text: "Public PDF", pages: [] }); mocks.reserve.mockRejectedValue(new Error("quota"));
  await expect(extractEquipment(input)).rejects.toThrow("quota"); expect(mocks.generate).not.toHaveBeenCalled();
});
