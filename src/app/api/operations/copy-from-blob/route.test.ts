import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  keys: { uploads: [] as string[], reports: [] as string[], videos: [] as string[] },
  blobs: new Map<string, string>(),
  objects: new Map<string, Uint8Array>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/config/runtime", () => ({ runtimeConfig: () => ({ CRON_SECRET: "s3cret" }) }));
vi.mock("@/db/schema", () => ({
  uploadedAssets: { objectKey: "uploads" },
  generatedReports: { objectKey: "reports" },
  proposalVideos: { objectKey: "videos" },
}));
vi.mock("drizzle-orm", () => ({ isNotNull: () => ({}) }));
vi.mock("@/db", () => ({
  db: () => ({
    select: () => ({
      from: (table: { objectKey: "uploads" | "reports" | "videos" }) => {
        const rows = state.keys[table.objectKey].map((key) => ({ key }));
        return Object.assign(Promise.resolve(rows), { where: async () => rows });
      },
    }),
  }),
}));
vi.mock("@/lib/storage/object-storage", () => ({
  objectStorageConfigured: () => true,
  putObject: async (key: string, body: Uint8Array) => { state.objects.set(key, body); },
  getObject: async (key: string) => {
    const body = state.objects.get(key);
    return body ? new Response(body as BodyInit, { headers: { "content-length": String(body.length) } }) : null;
  },
}));
vi.mock("@vercel/blob", () => ({
  get: async (key: string) => {
    const text = state.blobs.get(key);
    return text === undefined ? null : { stream: new Response(text).body, blob: { contentType: "application/pdf" } };
  },
}));

const { POST } = await import("./route");
const call = (query = "", token = "s3cret") =>
  POST(new Request(`http://x/api/operations/copy-from-blob${query}`, { method: "POST", headers: { authorization: `Bearer ${token}` } }));

describe("copy stored files from Vercel Blob", () => {
  beforeEach(() => {
    process.env.BLOB_READ_WRITE_TOKEN = "token";
    state.objects = new Map([["uploads/o/u/already", new TextEncoder().encode("done")]]);
    state.keys = { uploads: ["uploads/o/u/a", "uploads/o/u/already"], reports: ["reports/o/r/r.pdf"], videos: ["videos/o/v.mp4"] };
    state.blobs = new Map([["uploads/o/u/a", "rfp"], ["reports/o/r/r.pdf", "report"]]);
  });

  it("requires the operator secret", async () => {
    expect((await call("", "wrong")).status).toBe(401);
  });

  it("copies keys missing from object storage under the same key and reports the rest", async () => {
    const body = await (await call("?limit=10")).json();
    expect(body.total).toBe(4);
    expect(body.copied.map((c: { key: string }) => c.key).sort()).toEqual(["reports/o/r/r.pdf", "uploads/o/u/a"]);
    expect(body.alreadyCopied).toBe(1);
    expect(body.failed).toEqual([{ key: "videos/o/v.mp4", reason: "not found in Blob" }]);
    expect(body.nextOffset).toBeNull();
    expect(new TextDecoder().decode(state.objects.get("uploads/o/u/a"))).toBe("rfp");
  });

  it("pages through the keys", async () => {
    const first = await (await call("?limit=3")).json();
    expect(first.nextOffset).toBe(3);
    const second = await (await call("?offset=3&limit=3")).json();
    expect(second.nextOffset).toBeNull();
  });
});
