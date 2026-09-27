import { isVerifiedClean } from "@/lib/uploads/scan-policy";
import { after, type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { organizationMembers } from "@/db/schema/tenancy";
import { eq, and } from "drizzle-orm";
import { analysisState, claimDocumentAnalysis, executeDocumentAnalysis } from "@/lib/jobs/document-analysis";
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
  const membership = await db()
    .select()
    .from(organizationMembers)
    .where(and(eq(organizationMembers.organizationId, asset.organizationId), eq(organizationMembers.authUserId, authUserId)))
    .limit(1)
    .then(res => res[0]);
  if (!membership) return new NextResponse("Forbidden", { status: 403 });


  if (!isVerifiedClean(asset)) return NextResponse.json(analysisState(asset), { headers: { "Cache-Control": "private, no-store" } });

  if (request.method === "POST" && analysisState(asset).status !== "completed") {
    const claimed = await claimDocumentAnalysis(assetId);
    if (claimed) {
      after(() => executeDocumentAnalysis(claimed));
      return NextResponse.json(analysisState(claimed), { status: 202 });
    }
    // Another request owns the analysis; polling will return its result.
    return NextResponse.json({ status: "processing", result: null, error: null }, { status: 202 });
  }
  return NextResponse.json(analysisState(asset), { headers: { "Cache-Control": "private, no-store" } });
}
export const GET = handle;
export const POST = handle;
