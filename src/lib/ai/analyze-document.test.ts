import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), generate: vi.fn(), text: vi.fn(), destroy: vi.fn() }));
vi.mock("@vercel/blob", () => ({ get: mocks.get }));
vi.mock("ai", () => ({ generateText: mocks.generate, tool: (value: unknown) => value }));
vi.mock("./nvidia", () => ({ resolveDocumentModel: () => "document-model" }));
vi.mock("pdf-parse", () => ({ PDFParse: class { getText = mocks.text; destroy = mocks.destroy; } }));
import { analyzeDocument } from "./analyze-document";
const input = { projectSummary: "EV project", technicalRequirements: [], commercialRequirements: [], deliverables: [], constraints: [], datesAndDeadlines: [], contacts: [], openQuestions: [], budget: null };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.get.mockResolvedValue({ statusCode: 200, stream: new Response("pdf").body });
  mocks.text.mockResolvedValue({ text: "Document text" });
  mocks.generate.mockResolvedValue({ toolCalls: [{ toolName: "submit_analysis", input }] });
});
it("sends the schema through a forced tool call and validates returned facts", async () => {
  const result = await analyzeDocument("private/document.pdf");
  expect(result.projectSummary).toBe("EV project");
  expect(result).not.toHaveProperty("budget");
  expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({ toolChoice: { type: "tool", toolName: "submit_analysis" }, providerOptions: { nvidiaDocument: { reasoningEffort: "low" } } }));
  expect(mocks.generate.mock.calls[0][0].tools.submit_analysis.inputSchema.safeParse({}).success).toBe(false);
  expect(mocks.destroy).toHaveBeenCalledOnce();
});
it("rejects missing required fields rather than accepting an empty analysis", async () => {
  mocks.generate.mockResolvedValue({ toolCalls: [{ toolName: "submit_analysis", input: {} }] });
  await expect(analyzeDocument("private/document.pdf")).rejects.toThrow();
});
it("rejects PDFs requiring OCR without calling the model", async () => {
  mocks.text.mockResolvedValue({ text: "" });
  await expect(analyzeDocument("private/document.pdf")).rejects.toThrow("OCR");
  expect(mocks.generate).not.toHaveBeenCalled();
});
