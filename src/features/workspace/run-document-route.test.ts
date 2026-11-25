import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), context: vi.fn(), actor: vi.fn(), can: vi.fn(), run: vi.fn(), select: vi.fn(), from: vi.fn(), where: vi.fn(), limit: vi.fn(), values: vi.fn(), build: vi.fn(), word: vi.fn(), pdf: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("./queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("./run-queries", () => ({ getRunRecord: mocks.run }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/lib/authz/policy", () => ({ can: mocks.can }));
vi.mock("@/db", () => ({ db: () => ({ select: mocks.select, insert: () => ({ values: mocks.values }) }) }));
vi.mock("./document-brand", () => ({ getDocumentBrand: async () => (await mocks.limit())[0] ?? null }));
vi.mock("@/lib/reports/run-document", () => ({ buildRunDocument: mocks.build }));
vi.mock("@/lib/reports/word-document", () => ({ renderWordDocument: mocks.word }));
vi.mock("@/lib/reports/pdf-document", () => ({ renderPdfDocument: mocks.pdf }));
import { exportRunDocument } from "./run-document-route";
const runId = "11111111-1111-4111-8111-111111111111";
const params = Promise.resolve({ runId });
describe("organization-fenced document routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ data: { user: { id: "user" } } });
    mocks.context.mockResolvedValue({ organization: { id: "org" } }); mocks.actor.mockResolvedValue({ planTier: "pro", planExpiresAt: null }); mocks.can.mockReturnValue(true);
    mocks.run.mockResolvedValue({ id: runId, status: "succeeded", outputs: {} });
    mocks.select.mockReturnValue({ from: mocks.from }); mocks.from.mockReturnValue({ where: mocks.where }); mocks.where.mockReturnValue({ limit: mocks.limit });
    mocks.limit.mockResolvedValue([{ name: "Rauell Systems" }]); mocks.values.mockResolvedValue(undefined);
    mocks.build.mockReturnValue({ filename: "Rauell-Systems_Proposal" }); mocks.word.mockReturnValue(new Uint8Array([1, 2])); mocks.pdf.mockResolvedValue(new Uint8Array([3, 4]));
  });
  it("rejects unauthenticated and unauthorized requests before looking up runs", async () => {
    mocks.session.mockResolvedValueOnce({ data: null });
    expect((await exportRunDocument(params, "pdf")).status).toBe(401);
    mocks.can.mockReturnValueOnce(false);
    expect((await exportRunDocument(params, "docx")).status).toBe(403);
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("allows open-source Word and PDF downloads for all organizations regardless of planTier", async () => {
    mocks.actor.mockResolvedValue({ planTier: "free", planExpiresAt: null });
    expect((await exportRunDocument(params, "docx")).status).toBe(200);
    mocks.actor.mockResolvedValue({ planTier: "enterprise", planExpiresAt: new Date(0) });
    expect((await exportRunDocument(params, "pdf")).status).toBe(200);
    expect(mocks.build).toHaveBeenCalledTimes(2);
  });
  it("validates IDs and conceals foreign or absent runs", async () => {
    expect((await exportRunDocument(Promise.resolve({ runId: "bad" }), "pdf")).status).toBe(400);
    mocks.run.mockResolvedValueOnce(null);
    expect((await exportRunDocument(params, "pdf")).status).toBe(404);
    expect(mocks.run).toHaveBeenCalledWith("org", runId);
    expect(mocks.pdf).not.toHaveBeenCalled();
  });
  it("does not generate incomplete runs", async () => {
    mocks.run.mockResolvedValueOnce({ status: "queued", outputs: null });
    expect((await exportRunDocument(params, "docx")).status).toBe(409);
    expect(mocks.word).not.toHaveBeenCalled();
  });
  it.each(["pdf", "docx"] as const)("audits %s downloads and prevents caching", async format => {
    const response = await exportRunDocument(params, format);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-disposition")).toContain(`.${format}`);
    expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({ organizationId: "org", subjectId: runId, metadata: { format, templateVersion: 3 } }));
  });
  it("does not leak generation errors or send a file if audit fails", async () => {
    mocks.values.mockRejectedValueOnce(new Error("secret database detail"));
    const response = await exportRunDocument(params, "pdf");
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret database detail");
  });
});
