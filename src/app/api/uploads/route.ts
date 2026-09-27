import { type NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/lib/auth";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { uploadAssetSchema, MAX_UPLOAD_SIZE } from "@/features/uploads/schemas";
import { logger } from "@/lib/observability/logger";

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
        // Enforce file restrictions before issuing the upload token.
        const parsed = uploadAssetSchema.safeParse(
          typeof clientPayload === "string" ? JSON.parse(clientPayload) : {}
        );
        
        if (!parsed.success) {
          throw new Error("Invalid file metadata or unapproved MIME type.");
        }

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
      { status: 400 }
    );
  }
}
