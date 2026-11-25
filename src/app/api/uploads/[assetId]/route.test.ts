import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  get: vi.fn(), session: vi.fn(), rows: vi.fn(), generate: vi.fn(), text: vi.fn(), claim: vi.fn(), execute: vi.fn(), after: vi.fn(),
}));
// These tests cover the scanner flow; the scanning-disabled release is tested in
// src/lib/uploads/release-unscanned.test.ts.
vi.mock("@/lib/uploads/release-unscanned", () => ({ scanningEnabled: () => true, releaseWithoutScan: async () => undefined }));
vi.mock("@vercel/blob", () => ({ get: mocks.get }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/db", () => ({ db: () => {
  const query = { select: () => query, from: () => query, innerJoin: () => query, where: () => query, limit: mocks.rows };
  return query;
} }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/ai/nvidia", () => ({ resolveDocumentModel: () => "test-model" }));
vi.mock("next/server", async (original) => ({ ...await original<typeof import("next/server")>(), after: mocks.after }));
vi.mock("@/lib/jobs/document-analysis", () => ({
  claimDocumentAnalysis: mocks.claim, executeDocumentAnalysis: mocks.execute,
  analysisState: (asset: { analysisStatus: string; analysisResult?: unknown }) => ({ status: asset.analysisStatus, result: asset.analysisResult ?? null, error: null }),
}));
vi.mock("pdf-parse", () => ({ PDFParse: class { getText = mocks.text; destroy = async () => {}; } }));
import { GET } from "./route";
import { POST } from "./extract/route";

const asset = {
  id: "asset-1", objectKey: "documents/brief.pdf", organizationId: "org-1",
  contentType: "application/pdf", fileName: "brief.pdf", scanStatus: "clean", scanVerifiedAt: new Date(), deletedAt: null, analysisStatus: "idle",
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

it.each([GET, POST])("does not read storage for an unauthenticated request", async (handler) => {
  mocks.session.mockResolvedValue(null);
  expect((await handler(request, context)).status).toBe(401);
  expect(mocks.get).not.toHaveBeenCalled();
});

it.each([GET, POST])("does not read another organization's file", async (handler) => {
  mocks.rows.mockReset().mockResolvedValueOnce([asset]).mockResolvedValueOnce([]);
  expect((await handler(request, context)).status).toBe(404);
  expect(mocks.get).not.toHaveBeenCalled();
});

it("keeps quarantined downloads blocked", async () => {
  mocks.rows.mockReset().mockResolvedValueOnce([{ ...asset, scanStatus: "pending" }]).mockResolvedValueOnce([{}]);
  expect((await GET(request, context)).status).toBe(403);
  expect(mocks.get).not.toHaveBeenCalled();
});


const postRequest = new NextRequest("https://example.test/api/uploads/asset-1/extract", { method: "POST" });
it("returns cached analysis without scheduling another job", async () => {
  mocks.rows.mockReset().mockResolvedValueOnce([{ ...asset, analysisStatus: "completed", analysisResult: { projectSummary: "Saved" } }]).mockResolvedValueOnce([{}]);
  const response = await POST(postRequest, context);
  expect(await response.json()).toMatchObject({ status: "completed", result: { projectSummary: "Saved" } });
  expect(mocks.claim).not.toHaveBeenCalled();
  expect(mocks.after).not.toHaveBeenCalled();
});
it("returns immediately and schedules claimed work after the response", async () => {
  mocks.claim.mockResolvedValue({ ...asset, analysisStatus: "processing" });
  const response = await POST(postRequest, context);
  expect(response.status).toBe(202);
  expect(mocks.after).toHaveBeenCalledOnce();
  expect(mocks.execute).not.toHaveBeenCalled();
  await mocks.after.mock.calls[0][0]();
  expect(mocks.execute).toHaveBeenCalledOnce();
});
it("does not schedule duplicate work when another request owns the job", async () => {
  mocks.claim.mockResolvedValue(undefined);
  expect((await POST(postRequest, context)).status).toBe(409);
  expect(mocks.after).not.toHaveBeenCalled();
});

it.each(["pending", "scanning", "infected", "failed"])("blocks extraction while scan is %s", async (scanStatus) => {
  mocks.rows.mockReset().mockResolvedValueOnce([{ ...asset, scanStatus }]).mockResolvedValueOnce([{}]);
  await POST(postRequest, context);
  expect(mocks.claim).not.toHaveBeenCalled();
  expect(mocks.after).not.toHaveBeenCalled();
});
it("does not trust simulated historical clean results", async () => {
  mocks.rows.mockReset().mockResolvedValueOnce([{ ...asset, scanVerifiedAt: null }]).mockResolvedValueOnce([{}]);
  expect((await GET(request, context)).status).toBe(403);
  expect(mocks.get).not.toHaveBeenCalled();
});
