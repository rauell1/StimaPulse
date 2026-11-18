import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ configured: true, objects: new Map<string, string>() }));
const blob = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), del: vi.fn(), head: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => blob);
vi.mock("./object-storage", () => ({
  objectStorageConfigured: () => store.configured,
  putObject: vi.fn(async (key: string, body: Uint8Array) => { store.objects.set(key, new TextDecoder().decode(body)); }),
  getObject: vi.fn(async (key: string) => store.objects.has(key)
    ? new Response(store.objects.get(key), { headers: { "content-type": "application/json", "content-length": String(store.objects.get(key)!.length) } })
    : null),
  deleteObject: vi.fn(async (key: string) => { store.objects.delete(key); }),
}));

import { del, get, put } from "./blob-compat";

describe("blob-compat", () => {
  beforeEach(() => {
    store.configured = true; store.objects.clear();
    Object.values(blob).forEach(fn => fn.mockReset());
    process.env.BLOB_READ_WRITE_TOKEN = "legacy";
  });

  it("writes to object storage and reads it back without touching Vercel Blob", async () => {
    const saved = await put("reports/o/r/a.json", "{\"ok\":true}", { addRandomSuffix: false, contentType: "application/json" });
    expect(saved).toEqual({ pathname: "reports/o/r/a.json", url: "reports/o/r/a.json" });
    const read = await get("reports/o/r/a.json", { access: "private" });
    expect(read?.statusCode).toBe(200);
    expect(read?.blob.contentType).toBe("application/json");
    expect(await new Response(read!.stream).text()).toBe("{\"ok\":true}");
    expect(blob.put).not.toHaveBeenCalled();
    expect(blob.get).not.toHaveBeenCalled();
  });

  it("falls back to Vercel Blob for objects not copied yet", async () => {
    blob.get.mockResolvedValue({ statusCode: 200, stream: null, headers: new Headers(), blob: { pathname: "old", url: "old", contentType: "application/pdf", size: 3 } });
    const read = await get("uploads/o/u/old", { access: "private", useCache: false });
    expect(blob.get).toHaveBeenCalledWith("uploads/o/u/old", expect.objectContaining({ access: "private", useCache: false }));
    expect(read?.blob.contentType).toBe("application/pdf");
  });

  it("reports a missing object as null when there is no legacy store", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect(await get("missing")).toBeNull();
    expect(blob.get).not.toHaveBeenCalled();
  });

  it("adds a random suffix before the extension when asked", async () => {
    const saved = await put("uploads/a/b/file.pdf", "x", { addRandomSuffix: true });
    expect(saved.pathname).toMatch(/^uploads\/a\/b\/file-[0-9a-f]{21}\.pdf$/);
  });

  it("deletes from object storage and from the legacy store", async () => {
    await put("a.json", "1"); await put("b.json", "2");
    blob.del.mockResolvedValue(undefined);
    await del(["a.json", "b.json"], { token: "legacy" });
    expect(store.objects.size).toBe(0);
    expect(blob.del).toHaveBeenCalledWith(["a.json", "b.json"], { token: "legacy" });
  });

  it("passes straight through to Vercel Blob when object storage is not configured", async () => {
    store.configured = false;
    blob.put.mockResolvedValue({ pathname: "p", url: "https://x.blob/p" });
    expect(await put("p", "x", { contentType: "text/plain" })).toEqual({ pathname: "p", url: "https://x.blob/p" });
    await del("p");
    expect(blob.del).toHaveBeenCalledWith(["p"], {});
  });
});

describe("blob-compat with the REPORT_ARTIFACTS R2 bucket", () => {
  const contextKey = Symbol.for("__cloudflare-context__");
  const r2 = new Map<string, { value: string; contentType?: string }>();
  const bucket = {
    put: vi.fn(async (key: string, value: string | Uint8Array | ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }) => {
      const text = typeof value === "string" ? value : new TextDecoder().decode(value as Uint8Array);
      r2.set(key, { value: text, contentType: options?.httpMetadata?.contentType });
    }),
    get: vi.fn(async (key: string) => {
      const item = r2.get(key);
      return item ? { body: new Response(item.value).body!, size: item.value.length, httpMetadata: { contentType: item.contentType } } : null;
    }),
    delete: vi.fn(async (keys: string | string[]) => { for (const key of [keys].flat()) r2.delete(key); }),
  };

  beforeEach(() => {
    store.configured = true; store.objects.clear(); r2.clear();
    Object.values(blob).forEach(fn => fn.mockReset());
    Object.values(bucket).forEach(fn => fn.mockClear());
    (globalThis as Record<symbol, unknown>)[contextKey] = { env: { REPORT_ARTIFACTS: bucket } };
  });

  it("stores and reads report files in R2, not object storage", async () => {
    await put("reports/o/r/a.json", "{\"ok\":true}", { addRandomSuffix: false, contentType: "application/json" });
    expect(bucket.put).toHaveBeenCalledWith("reports/o/r/a.json", "{\"ok\":true}", { httpMetadata: { contentType: "application/json" } });
    expect(store.objects.size).toBe(0);
    const read = await get("reports/o/r/a.json");
    expect(read?.blob.contentType).toBe("application/json");
    expect(await new Response(read!.stream).text()).toBe("{\"ok\":true}");
  });

  it("keeps other objects in object storage", async () => {
    await put("uploads/o/u/file.pdf", "x", { contentType: "application/pdf" });
    expect(bucket.put).not.toHaveBeenCalled();
    expect(store.objects.has("uploads/o/u/file.pdf")).toBe(true);
  });

  it("reads reports written before the move from object storage", async () => {
    store.objects.set("reports/o/r/old.json", "{\"old\":true}");
    const read = await get("reports/o/r/old.json");
    expect(await new Response(read!.stream).text()).toBe("{\"old\":true}");
  });

  it("deletes report files from R2 and the other stores", async () => {
    await put("reports/o/r/a.json", "1");
    store.objects.set("reports/o/r/a.json", "1");
    blob.del.mockResolvedValue(undefined);
    await del("reports/o/r/a.json");
    expect(r2.size).toBe(0);
    expect(store.objects.size).toBe(0);
  });

  afterAll(() => { delete (globalThis as Record<symbol, unknown>)[contextKey]; });
});
