import { resolveActor } from "@/lib/authz/membership";
import { isVerifiedClean, scanMessage } from "@/lib/uploads/scan-policy";
import { get } from "@/lib/storage/blob-compat";
import { type NextRequest, NextResponse, after } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "@/lib/observability/logger";
import { releaseWithoutScan, scanningEnabled } from "@/lib/uploads/release-unscanned";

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
  const membership = await resolveActor(authUserId, asset.organizationId);
  if (!membership) {
    return new NextResponse("Not Found", { status: 404 });
  }

  if (!isVerifiedClean(asset)) {
    // Uploads from before scanning was disabled are released on first use.
    if (asset.scanStatus === "pending" && !scanningEnabled()) after(() => releaseWithoutScan(asset.id));
    return new NextResponse(scanMessage(asset.scanStatus), { status: 403 });
  }

  // Authorize above, then stream private storage through this route.
  try {
    const blob = await get(asset.objectKey, { access: "private", useCache: false });
    if (!blob) return new NextResponse("Not Found", { status: 404 });
    if (blob.statusCode !== 200) {
      return new NextResponse("Upstream storage error", { status: 502 });
    }

    return new NextResponse(blob.stream, {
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
