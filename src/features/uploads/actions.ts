"use server";
import { randomUUID } from "node:crypto";
import { uploadPrefix } from "@/lib/uploads/ownership";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { and, eq, isNull } from "drizzle-orm";
import { getWorkspaceContext } from "@/features/workspace/queries";
export async function getAssetByPathname(pathname: string) {
  const context = await getWorkspaceContext();
  if (!context?.organization) return null;
  const assets = await db().select({ id: uploadedAssets.id, fileName: uploadedAssets.fileName,
    scanStatus: uploadedAssets.scanStatus }).from(uploadedAssets).where(and(
      eq(uploadedAssets.objectKey, pathname), eq(uploadedAssets.organizationId, context.organization.id),
      isNull(uploadedAssets.deletedAt))).limit(1);
  return assets[0] || null;
}

export async function createUploadPath() {
  const context = await getWorkspaceContext();
  if (!context?.organization || !context.authUserId || context.organization.role === "viewer") throw new Error("Upload not permitted");
  return uploadPrefix(context.organization.id, context.authUserId) + randomUUID();
}

/**
 * Where the browser sends uploads: "server" streams the file through
 * /api/uploads/direct into S3-compatible object storage (Neon, later R2);
 * "blob" uses the Vercel Blob client upload.
 */
export async function getUploadMode(): Promise<"server" | "blob"> {
  const { objectStorageConfigured } = await import("@/lib/storage/object-storage");
  return objectStorageConfigured() ? "server" : "blob";
}
