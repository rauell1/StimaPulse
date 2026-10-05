import { db } from "@/db";
import { reserveUsage, quotaFailure, QuotaExceeded } from "@/lib/security/reservations";
import { ownsUploadPath } from "@/lib/uploads/ownership";
import { createInMemoryRateLimiter } from "@/lib/security/rate-limit";
import { type NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/lib/auth";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { uploadAssetSchema, MAX_UPLOAD_SIZE } from "@/features/uploads/schemas";
import { logger } from "@/lib/observability/logger";

const uploadLimiter = createInMemoryRateLimiter({ limit: 10, windowMs: 3_600_000 }, "upload");

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: HandleUploadBody;
  try {
    const raw: unknown = await request.json();
    if (!raw || typeof raw !== "object") throw new Error("invalid body");
    body = raw as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        // We rely on Neon Auth and organization context for upload authorization
        const session = await auth.getSession();
        if (!session?.data?.user) {
          throw new Error("Unauthorized");
        }
        // In strict multi-tenant, verify they belong to an org context
        const ctx = await getWorkspaceContext();
        if (!ctx?.organization) {
          throw new Error("No organization context");
        }
        if (ctx.organization.role === "viewer" || !ownsUploadPath(pathname, ctx.organization.id, session.data.user.id)) throw new Error("Upload not permitted");
        const limit = await uploadLimiter.check(ctx.organization.id);
        if (!limit.allowed) throw new Error(limit.available === false ? "Upload protection unavailable. Try later." : "Upload limit reached. Try later.");
        // Enforce file restrictions before issuing the upload token.
        const parsed = uploadAssetSchema.safeParse(
          typeof clientPayload === "string" ? JSON.parse(clientPayload) : {}
        );
        
        if (!parsed.success) {
          throw new Error("Invalid file metadata or unapproved MIME type.");
        }

        await db().batch([reserveUsage(ctx.organization.id,crypto.randomUUID(),"upload-token",1,100),
          reserveUsage(ctx.organization.id,crypto.randomUUID(),"upload-transfer-bytes",MAX_UPLOAD_SIZE,512*1024*1024)]);
        return {
          allowedContentTypes: [parsed.data.contentType],
          maximumSizeInBytes: MAX_UPLOAD_SIZE,
          addRandomSuffix: true,
          allowOverwrite: false,
        };
      },
    });
    
    return NextResponse.json(jsonResponse);
  } catch (error) {
    logger.error("upload failed", { error: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json(
      { error: "Upload request could not be completed" },
      { status: quotaFailure(error) || error instanceof QuotaExceeded ? 429 : 503 }
    );
  }
}
