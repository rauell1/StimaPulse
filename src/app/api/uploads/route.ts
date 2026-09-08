import { type NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/lib/auth";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { uploadAssetSchema, MAX_UPLOAD_SIZE } from "@/features/uploads/schemas";
import { logger } from "@/lib/observability/logger";
import { dispatchMalwareScan } from "@/lib/jobs/malware-scan";
import { z } from "zod";

export const dynamic = "force-dynamic";

const uploadTokenPayloadSchema = uploadAssetSchema.extend({
  organizationId: z.string().uuid(),
  authUserId: z.string().min(1).max(255),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: HandleUploadBody;
  try {
    const raw: unknown = await request.json();
    if (!raw || typeof raw !== "object") throw new Error("invalid body");
    body = raw as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });
  }

  // We rely on Neon Auth and organization context for upload authorization
  let authUserId: string;
  let organizationId: string;
  try {
    const session = await auth.getSession();
    if (!session?.data?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    authUserId = session.data.user.id;
    // In strict multi-tenant, verify they belong to an org context
    const ctx = await getWorkspaceContext();
    if (!ctx?.organization) {
      return NextResponse.json({ error: "No organization context" }, { status: 403 });
    }
    organizationId = ctx.organization.id;
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        // Enforce file restrictions before issuing the upload token.
        // `pathname` and `clientPayload` can be used to validate intent.
        // We ensure random keys by forcing Vercel Blob to generate unique paths
        // or prefixing them with the org id.
        const parsed = uploadAssetSchema.safeParse(
          typeof clientPayload === "string" ? JSON.parse(clientPayload) : {}
        );
        
        if (!parsed.success) {
          throw new Error("Invalid file metadata or unapproved MIME type.");
        }

        return {
          allowedContentTypes: [parsed.data.contentType],
          maximumSizeInBytes: MAX_UPLOAD_SIZE,
          tokenPayload: JSON.stringify({
            organizationId,
            authUserId,
            contentType: parsed.data.contentType,
            fileName: parsed.data.fileName,
            byteSize: parsed.data.byteSize,
          }),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        if (!tokenPayload) {
          throw new Error("Missing token payload");
        }
        
        const payload = uploadTokenPayloadSchema.parse(JSON.parse(tokenPayload));
        if (payload.organizationId !== organizationId || payload.authUserId !== authUserId) {
          throw new Error("Upload identity mismatch");
        }
        
        // Insert record into our database
        const inserted = await db().insert(uploadedAssets).values({
          organizationId: payload.organizationId,
          objectKey: blob.pathname,
          fileName: payload.fileName,
          contentType: payload.contentType,
          byteSize: payload.byteSize,
          uploadedBy: payload.authUserId,
          scanStatus: "pending",
        }).returning({ id: uploadedAssets.id });
        
        const assetId = inserted[0]?.id;
        if (assetId) {
          logger.info("asset uploaded", { assetId, org: payload.organizationId });
          await dispatchMalwareScan(assetId);
        }
      },
    });
    
    return NextResponse.json(jsonResponse);
  } catch (error) {
    logger.error("upload failed", { error: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json(
      { error: "Upload request could not be completed" },
      { status: 400 }
    );
  }
}
