import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  get: vi.fn(), session: vi.fn(), rows: vi.fn(), generate: vi.fn(), text: vi.fn(),
}));
vi.mock("@vercel/blob", () => ({ get: mocks.get }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/db", () => ({ db: () => {
  const query = { select: () => query, from: () => query, where: () => query, limit: mocks.rows };
  return query;
} }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/ai/nvidia", () => ({ resolveDocumentModel: () => "test-model" }));
vi.mock("ai", () => ({ generateObject: mocks.generate }));
vi.mock("pdf-parse", () => ({ PDFParse: class { getText = mocks.text; destroy = async () => {}; } }));
import { GET } from "./route";
import { POST } from "./extract/route";

const asset = {
  id: "asset-1", objectKey: "documents/brief.pdf", organizationId: "org-1",
  contentType: "application/pdf", fileName: "brief.pdf", scanStatus: "clean", deletedAt: null,
};
const request = new NextRequest("https://example.test/api/uploads/asset-1");
const context = { params: Promise.resolve({ assetId: "asset-1" }) };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ data: { user: { id: "user-1" } } });
  mocks.rows.mockResolvedValueOnce([asset]).mockResolvedValueOnce([{ id: "member-1" }]);
  mocks.get.mockResolvedValue({ statusCode: 200, stream: new Response("private document").body });
  mocks.text.mockResolvedValue({ text: "Project document" });
  mocks.generate.mockResolvedValue({ object: { projectSummary: "Project brief" } });
});

it("streams private downloads through the authorized route with no caching", async () => {
  const response = await GET(request, context);
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("private document");
  expect(mocks.get).toHaveBeenCalledWith(asset.objectKey, { access: "private", useCache: false });
  expect(response.headers.get("cache-control")).toContain("no-store");
});

it("reads private PDF contents for extraction", async () => {
  const response = await POST(request, context);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ projectSummary: "Project brief" });
  expect(mocks.get).toHaveBeenCalledWith(asset.objectKey, { access: "private", useCache: false });
});

it.each([GET, POST])("does not read storage for an unauthenticated request", async (handler) => {
  mocks.session.mockResolvedValue(null);
  expect((await handler(request, context)).status).toBe(401);
  expect(mocks.get).not.toHaveBeenCalled();
});

it.each([GET, POST])("does not read another organization's file", async (handler) => {
  mocks.rows.mockReset().mockResolvedValueOnce([asset]).mockResolvedValueOnce([]);
  expect((await handler(request, context)).status).toBe(403);
  expect(mocks.get).not.toHaveBeenCalled();
});

it("keeps quarantined downloads blocked", async () => {
  mocks.rows.mockReset().mockResolvedValueOnce([{ ...asset, scanStatus: "pending" }]).mockResolvedValueOnce([{}]);
  expect((await GET(request, context)).status).toBe(403);
  expect(mocks.get).not.toHaveBeenCalled();
});

it.each([GET, POST])("returns 404 when the private blob is missing", async (handler) => {
  mocks.get.mockResolvedValue(null);
  expect((await handler(request, context)).status).toBe(404);
});


it("accepts unknown optional model values without filling inputs with null", async () => {
  mocks.generate.mockImplementation(async ({ schema }) => ({ object: schema.parse({
    projectSummary: "EV charging project", energyDemandKwhPerDay: null, budget: null,
    technicalRequirements: [], commercialRequirements: [], deliverables: [],
    constraints: [], datesAndDeadlines: [], contacts: [], openQuestions: [],
  }) }));
  const response = await POST(request, context);
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.projectSummary).toBe("EV charging project");
  expect(result).not.toHaveProperty("energyDemandKwhPerDay");
  expect(result).not.toHaveProperty("budget");
});


it("requests low reasoning effort for document extraction", async () => {
  await POST(request, context);
  expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({
    providerOptions: { "nvidia-document": { reasoningEffort: "low" } },
  }));
});

it("returns a recoverable timeout without exposing internal errors", async () => {
  mocks.generate.mockRejectedValue(new DOMException("internal timeout details", "TimeoutError"));
  const response = await POST(request, context);
  expect(response.status).toBe(504);
  expect(await response.text()).toContain("Your document is still uploaded");
});
