import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), get: vi.fn(), insert: vi.fn(), ready: vi.fn(), allowed: true }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.auth } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: async () => ({ organization: { id: "11111111-1111-4111-8111-111111111111" } }) }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: async () => ({}) }));
vi.mock("@/lib/authz/policy", () => ({ can: () => mocks.allowed }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ BLOB_READ_WRITE_TOKEN: "blob" }) }));
vi.mock("@vercel/blob", () => ({ get: mocks.get }));
vi.mock("@/db", () => ({ db: () => ({ insert: () => ({ values: mocks.insert }) }) }));
vi.mock("@/features/proposal-videos/service", () => ({ VIDEO_FORMATS: ["landscape", "vertical"], readyVideoObject: mocks.ready }));
import { GET } from "./route";

const runId = "22222222-2222-4222-8222-222222222222";
const call = (format: string, headers: Record<string, string> = {}, query = "") =>
  GET(new Request(`https://example.test/api/runs/${runId}/videos/${format}${query}`, { headers }), { params: Promise.resolve({ runId, format }) });
const blob = (headers: Record<string, string>) => ({ statusCode: 200, stream: new Blob(["video"]).stream(), headers: new Headers(headers), blob: {} });

describe("proposal video file", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.allowed = true;
    mocks.auth.mockResolvedValue({ data: { user: { id: "user" } } });
    mocks.ready.mockResolvedValue("proposal-videos/org/run/id-vertical.mp4");
  });

  it("serves only ready videos to members", async () => {
    mocks.auth.mockResolvedValueOnce({ data: null });
    expect((await call("vertical")).status).toBe(401);
    mocks.allowed = false;
    expect((await call("vertical")).status).toBe(403);
    mocks.allowed = true;
    expect((await call("square")).status).toBe(404);
    mocks.ready.mockResolvedValueOnce(null);
    expect((await call("vertical")).status).toBe(404);
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it("answers byte ranges so Safari can play the video", async () => {
    mocks.get.mockResolvedValue(blob({ "content-range": "bytes 0-1/2400000", "content-length": "2" }));
    const response = await call("vertical", { range: "bytes=0-1" });
    expect(mocks.get.mock.calls[0][1]).toMatchObject({ access: "private", headers: { Range: "bytes=0-1" } });
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 0-1/2400000");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-disposition")).toMatch(/^inline/);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("ignores malformed ranges and reports unsatisfiable ones", async () => {
    mocks.get.mockResolvedValueOnce(blob({ "content-length": "5" }));
    expect((await call("vertical", { range: "bytes=0-1,5-9" })).status).toBe(200);
    expect(mocks.get.mock.calls[0][1].headers).toBeUndefined();
    mocks.get.mockRejectedValueOnce(new Error("416"));
    expect((await call("vertical", { range: "bytes=99999999-" })).status).toBe(416);
  });

  it("records downloads as an audit event", async () => {
    mocks.get.mockResolvedValue(blob({ "content-length": "5" }));
    const response = await call("landscape", {}, "?download=1");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="StimaPulse_SP-22222222_landscape.mp4"');
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ action: "proposal-video.download", subjectId: runId, metadata: { format: "landscape" } }));
  });
});
