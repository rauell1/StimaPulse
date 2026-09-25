"use server";

import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { eq } from "drizzle-orm";

export async function getAssetByPathname(pathname: string) {
  const assets = await db().select().from(uploadedAssets).where(eq(uploadedAssets.objectKey, pathname)).limit(1);
  return assets[0] || null;
}