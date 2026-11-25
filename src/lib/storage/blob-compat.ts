import "server-only";
import * as vercelBlob from "@vercel/blob";
import { deleteObject, getObject, objectStorageConfigured, putObject } from "./object-storage";
import { isReportKey, reportBucket } from "./report-bucket";

/**
 * Drop-in replacement for the parts of @vercel/blob this app uses (get, put,
 * del, head), so call sites keep their shape while storage moves.
 *
 * - With S3-compatible object storage configured (Neon today, R2 later; see
 *   ./object-storage.ts), writes go there.
 * - Reads try object storage first and fall back to Vercel Blob for objects
 *   that have not been copied yet (while BLOB_READ_WRITE_TOKEN is set).
 * - Deletes remove the object from both, so nothing is left behind.
 * - Without object storage it is a straight pass-through to @vercel/blob.
 * - Report files (keys under reports/) go to the REPORT_ARTIFACTS R2 bucket
 *   when it is bound (./report-bucket.ts); reads fall back to the stores
 *   above for reports written before the move.
 *
 * Object keys are the same pathnames the app already stores in the database.
 */

const legacyBlobAvailable = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const localStorageDir = () => process.env.LOCAL_STORAGE_DIR?.trim() || "";

async function localFilePath(pathname: string): Promise<string> {
  const path = await import("node:path");
  const root = path.resolve(localStorageDir());
  const normalized = pathname.replace(/^\/+/, "");
  const resolved = path.resolve(root, normalized);
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    throw new Error("Invalid local storage path");
  }
  return resolved;
}

type GetOptions = { access?: "private" | "public"; token?: string; useCache?: boolean; headers?: Record<string, string> };
export type StoredObject = {
  statusCode: number;
  stream: ReadableStream<Uint8Array> | null;
  headers: Headers;
  blob: { pathname: string; url: string; contentType: string; size: number };
};

/** The object, or null when it does not exist. Range requests answer with statusCode 200 and a content-range header, as @vercel/blob does. */
export async function get(pathname: string, options: GetOptions = {}): Promise<StoredObject | null> {
  if (localStorageDir()) {
    try {
      const fs = await import("node:fs/promises");
      const filePath = await localFilePath(pathname);
      const data = await fs.readFile(filePath);
      const contentType = "application/octet-stream";
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(data));
          controller.close();
        },
      });
      return {
        statusCode: 200,
        stream,
        headers: new Headers({ "content-type": contentType, "content-length": String(data.byteLength) }),
        blob: { pathname, url: pathname, contentType, size: data.byteLength },
      };
    } catch {
      return null;
    }
  }
  const bucket = isReportKey(pathname) ? reportBucket() : null;
  if (bucket) {
    const object = await bucket.get(pathname);
    if (object) {
      const contentType = object.httpMetadata?.contentType ?? "application/octet-stream";
      return {
        statusCode: 200,
        stream: object.body,
        headers: new Headers({ "content-type": contentType, "content-length": String(object.size) }),
        blob: { pathname, url: pathname, contentType, size: object.size },
      };
    }
  }
  if (objectStorageConfigured()) {
    const object = await getObject(pathname, options.headers);
    if (object) {
      const contentType = object.headers.get("content-type") ?? "application/octet-stream";
      return {
        statusCode: 200,
        stream: object.body,
        headers: object.headers,
        blob: { pathname, url: pathname, contentType, size: Number(object.headers.get("content-length") ?? 0) },
      };
    }
    if (!legacyBlobAvailable()) return null;
  }
  return vercelBlob.get(pathname, { access: "private", ...options } as Parameters<typeof vercelBlob.get>[1]) as Promise<StoredObject | null>;
}

type PutOptions = { access?: "private" | "public"; addRandomSuffix?: boolean; allowOverwrite?: boolean; contentType?: string; token?: string };
type PutBody = string | ArrayBuffer | Uint8Array | Blob;

export async function put(pathname: string, body: PutBody, options: PutOptions = {}): Promise<{ pathname: string; url: string }> {
  if (localStorageDir()) {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const key = options.addRandomSuffix ? withRandomSuffix(pathname) : pathname;
    const filePath = await localFilePath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const bytes =
      typeof body === "string"
        ? new TextEncoder().encode(body)
        : body instanceof Blob
          ? new Uint8Array(await body.arrayBuffer())
          : body instanceof ArrayBuffer
            ? new Uint8Array(body)
            : body;
    await fs.writeFile(filePath, bytes);
    return { pathname: key, url: key };
  }
  const bucket = isReportKey(pathname) ? reportBucket() : null;
  if (bucket) {
    const key = options.addRandomSuffix ? withRandomSuffix(pathname) : pathname;
    const value = body instanceof Blob ? await body.arrayBuffer() : body;
    await bucket.put(key, value, { httpMetadata: { contentType: options.contentType ?? "application/octet-stream" } });
    return { pathname: key, url: key };
  }
  if (objectStorageConfigured()) {
    const key = options.addRandomSuffix ? withRandomSuffix(pathname) : pathname;
    const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
    await putObject(key, bytes, options.contentType ?? "application/octet-stream");
    return { pathname: key, url: key };
  }
  return vercelBlob.put(pathname, body as Parameters<typeof vercelBlob.put>[1], { access: "private", ...options } as Parameters<typeof vercelBlob.put>[2]);
}

export async function del(target: string | string[], options: { token?: string } = {}): Promise<void> {
  const keys = Array.isArray(target) ? target : [target];
  if (localStorageDir()) {
    const fs = await import("node:fs/promises");
    for (const key of keys) {
      const filePath = await localFilePath(pathnameOf(key));
      await fs.rm(filePath, { force: true }).catch(() => undefined);
    }
    return;
  }
  const bucket = reportBucket();
  if (bucket) {
    const reportKeys = keys.filter((key): key is string => typeof key === "string").map(pathnameOf).filter(isReportKey);
    if (reportKeys.length) await bucket.delete(reportKeys);
  }
  if (objectStorageConfigured()) {
    for (const key of keys) await deleteObject(pathnameOf(key));
    if (legacyBlobAvailable()) await vercelBlob.del(keys, options).catch(() => undefined);
    return;
  }
  await vercelBlob.del(keys, options);
}

export { head } from "@vercel/blob";

function pathnameOf(keyOrUrl: string): string {
  if (!/^https?:\/\//.test(keyOrUrl)) return keyOrUrl;
  return decodeURIComponent(new URL(keyOrUrl).pathname.replace(/^\/+/, ""));
}

function withRandomSuffix(pathname: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 21);
  const slash = pathname.lastIndexOf("/");
  const dot = pathname.lastIndexOf(".");
  return dot > slash ? `${pathname.slice(0, dot)}-${suffix}${pathname.slice(dot)}` : `${pathname}-${suffix}`;
}
