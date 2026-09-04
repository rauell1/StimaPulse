import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { uploadedAssets, organizationMembers } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { logger } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ assetId: string }> }
): Promise<NextResponse> {
  const { assetId } = await params;

  // Authenticate user
  let authUserId: string;
  try {
    const session = await auth.getSession();
    if (!session?.data?.user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
    authUserId = session.data.user.id;
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // Look up asset and verify permissions
  const asset = await db()
    .select()
    .from(uploadedAssets)
    .where(eq(uploadedAssets.id, assetId))
    .limit(1)
    .then(res => res[0]);

  if (!asset || asset.deletedAt) {
    return new NextResponse("Not Found", { status: 404 });
  }

  // Check if the user is a member of the organization that owns this asset
  const membership = await db()
    .select()
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.organizationId, asset.organizationId),
        eq(organizationMembers.authUserId, authUserId)
      )
    )
    .limit(1)
    .then(res => res[0]);

  if (!membership) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  // Quarantine check
  if (asset.scanStatus !== "clean") {
    return new NextResponse(
      asset.scanStatus === "pending" 
        ? "File is currently being scanned for malware and is quarantined."
        : "File has been flagged for malware and cannot be downloaded.", 
      { status: 403 }
    );
  }

  // Vercel Blob URLs are stored in objectKey
  // Since we don't expose them directly to the client for privacy,
  // we proxy the download through this authorized route.
  try {
    // In a real Vercel Blob setup, blob.url might be available, 
    // but objectKey might be the pathname. Vercel blob public URLs look like:
    // https://[store-id].public.blob.vercel-storage.com/[pathname]
    // If we only have objectKey, we need to construct the URL or if objectKey IS the url:
    const fileUrl = asset.objectKey.startsWith("http") 
      ? asset.objectKey 
      : `https://${process.env.BLOB_STORE_ID}.public.blob.vercel-storage.com/${asset.objectKey}`;
      
    const response = await fetch(fileUrl);
    if (!response.ok) {
      logger.error("failed to fetch from vercel blob", { status: response.status, url: fileUrl });
      return new NextResponse("Upstream storage error", { status: 502 });
    }

    return new NextResponse(response.body, {
      headers: {
        "Content-Type": asset.contentType,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(asset.fileName)}"`,
        // Cache control to prevent browsers from caching sensitive files broadly
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
      },
    });
  } catch (error) {
    logger.error("asset download failed", { assetId, error: String(error) });
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
