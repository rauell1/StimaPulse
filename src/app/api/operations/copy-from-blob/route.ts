/**
 * One-time copy of stored files from Vercel Blob to object storage (Neon).
 *
 * POST /api/operations/copy-from-blob?offset=0&limit=25
 * Authorization: Bearer <CRON_SECRET>
 *
 * Uploaded files, generated reports and proposal videos keep the same object
 * key in both stores, and src/lib/storage/blob-compat.ts already reads object
 * storage first, so no database row changes: each key that is not yet in
 * object storage is read from Blob (BLOB_READ_WRITE_TOKEN), written under the
 * same key and checked by size. Keys missing from Blob are reported (reports
 * and videos can be generated again). Call again with "nextOffset" until it
 * is null.
 */

import { createHash, timingSafeEqual } from "node:crypto";
import { isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { generatedReports, proposalVideos, uploadedAssets } from "@/db/schema";
import { runtimeConfig } from "@/lib/config/runtime";
import { getObject, objectStorageConfigured, putObject } from "@/lib/storage/object-storage";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_BATCH = 50;

function authorized(request: Request): boolean {
  const secret = runtimeConfig().CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!secret || !token) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(token), digest(secret));
}

async function storedKeys(): Promise<string[]> {
  const database = db();
  const [uploads, reports, videos] = await Promise.all([
    database.select({ key: uploadedAssets.objectKey }).from(uploadedAssets),
    database.select({ key: generatedReports.objectKey }).from(generatedReports).where(isNotNull(generatedReports.objectKey)),
    database.select({ key: proposalVideos.objectKey }).from(proposalVideos).where(isNotNull(proposalVideos.objectKey)),
  ]);
  const keys = new Set<string>();
  for (const row of [...uploads, ...reports, ...videos]) if (row.key) keys.add(row.key);
  return [...keys].sort();
}

/** Size of the object in object storage, or null when it is not there. */
async function storedSize(key: string): Promise<number | null> {
  const object = await getObject(key);
  if (!object) return null;
  await object.body?.cancel();
  return Number(object.headers.get("content-length") ?? -1);
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!objectStorageConfigured()) return NextResponse.json({ error: "Object storage is not configured" }, { status: 503 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "BLOB_READ_WRITE_TOKEN is needed to read the old files" }, { status: 503 });
  }

  const params = new URL(request.url).searchParams;
  const offset = Math.max(0, Math.trunc(Number(params.get("offset") ?? 0)) || 0);
  const limit = Math.min(Math.max(Math.trunc(Number(params.get("limit") ?? 25)) || 25, 1), MAX_BATCH);
  const keys = await storedKeys();
  const batch = keys.slice(offset, offset + limit);
  const { get } = await import("@vercel/blob");

  const copied: { key: string; bytes: number }[] = [];
  const alreadyCopied: string[] = [];
  const failed: { key: string; reason: string }[] = [];
  for (const key of batch) {
    try {
      if ((await storedSize(key)) !== null) { alreadyCopied.push(key); continue; }
      const blob = await get(key, { access: "private", useCache: false });
      if (!blob?.stream) throw new Error("not found in Blob");
      const bytes = new Uint8Array(await new Response(blob.stream).arrayBuffer());
      if (bytes.length === 0) throw new Error("empty file");
      await putObject(key, bytes, blob.blob.contentType || "application/octet-stream");
      const size = await storedSize(key);
      if (size !== bytes.length) throw new Error(`stored copy has ${size} of ${bytes.length} bytes`);
      copied.push({ key, bytes: bytes.length });
    } catch (error) {
      failed.push({ key, reason: String((error as Error).message).slice(0, 200) });
    }
  }

  const next = offset + batch.length;
  return NextResponse.json({
    total: keys.length,
    copied,
    alreadyCopied: alreadyCopied.length,
    failed,
    nextOffset: next < keys.length ? next : null,
  }, { headers: { "Cache-Control": "no-store" } });
}
