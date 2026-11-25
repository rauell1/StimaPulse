import { createInMemoryRateLimiter } from "@/lib/security/rate-limit";
import { resolveActor } from "@/lib/authz/membership";
import { isVerifiedClean } from "@/lib/uploads/scan-policy";
import { releaseWithoutScan, scanningEnabled } from "@/lib/uploads/release-unscanned";
import { after, type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";

import { eq } from "drizzle-orm";
import { analysisState, claimDocumentAnalysis, executeDocumentAnalysis } from "@/lib/jobs/document-analysis";
const analysisLimiter = createInMemoryRateLimiter({ limit: 20, windowMs: 3_600_000 }, "document-analysis");
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;
async function handle(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  // Authenticate user
  let authUserId: string;
  try {
    const session = await auth.getSession();
    if (!session?.data?.user) return new NextResponse("Unauthorized", { status: 401 });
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

  if (!asset || asset.deletedAt) return new NextResponse("Not Found", { status: 404 });
  if (asset.contentType !== "application/pdf") return new NextResponse("Only PDFs can be extracted", { status: 400 });

  // verify org membership
  const membership = await resolveActor(authUserId, asset.organizationId);
  if (!membership) return new NextResponse("Not Found", { status: 404 });


  if (!isVerifiedClean(asset)) {
    // Uploads from before scanning was disabled are released on first use.
    if (asset.scanStatus === "pending" && !scanningEnabled()) after(() => releaseWithoutScan(asset.id));
    return NextResponse.json(analysisState(asset), { headers: { "Cache-Control": "private, no-store" } });
  }

  if (request.method === "POST" && analysisState(asset).status !== "completed") {
    if (membership.role === "viewer") return new NextResponse("Forbidden", { status: 403 });
    const limit = await analysisLimiter.check(asset.organizationId);
    if (!limit.allowed) return NextResponse.json({ error: "Analysis temporarily unavailable. Try later." }, { status: limit.available === false ? 503 : 429, headers: { "Retry-After": "60" } });
    if (analysisState(asset).retryable === false) return NextResponse.json(analysisState(asset), { status: 422 });
    const claimed = await claimDocumentAnalysis(assetId);
    if (claimed) {
      after(() => executeDocumentAnalysis(claimed));
      return NextResponse.json(analysisState(claimed), { status: 202 });
    }
    // A concurrent claim, suspension, deletion or exhausted budget can prevent a claim.
    return NextResponse.json({ status: "failed", result: null, error: "Analysis was not started. Refresh to check the current status." }, { status: 409 });
  }
  return NextResponse.json(analysisState(asset), { headers: { "Cache-Control": "private, no-store" } });
}
export const GET = handle;
export const POST = handle;
