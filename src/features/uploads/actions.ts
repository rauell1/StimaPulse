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
