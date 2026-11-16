import { get } from "@/lib/storage/blob-compat";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { serverEnv } from "@/lib/config/env";
import { readyVideoObject, VIDEO_FORMATS } from "@/features/proposal-videos/service";
import { proposalReference } from "@/features/proposal-videos/variables";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const notFound = () => Response.json({ error: "Video not found." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });

/**
 * Streams a ready video. `?download=1` saves it; otherwise it plays in the
 * page. Byte ranges pass through to Blob because Safari only plays video from
 * servers that answer them.
 */
export async function GET(request: Request, { params }: { params: Promise<{ runId: string; format: string }> }) {
  const { data: session } = await auth.getSession();
  if (!session?.user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return notFound();
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "report.read", { organizationId })) return Response.json({ error: "You do not have permission to open videos." }, { status: 403 });
  const { runId, format } = await params;
  const parsedFormat = z.enum(VIDEO_FORMATS).safeParse(format);
  if (!z.uuid().safeParse(runId).success || !parsedFormat.success) return notFound();

  const objectKey = await readyVideoObject(organizationId, runId, parsedFormat.data);
  if (!objectKey) return notFound();
  const range = request.headers.get("range");
  const forwardRange = range && /^bytes=\d*-\d*$/.test(range) ? { Range: range } : undefined;
  // Blob rejects an unsatisfiable range with an error rather than a 416 result.
  const blob = await get(objectKey, { access: "private", token: serverEnv().BLOB_READ_WRITE_TOKEN, headers: forwardRange }).catch((error: unknown) => {
    if (forwardRange) return "unsatisfiable" as const;
    throw error;
  });
  if (blob === "unsatisfiable") return new Response(null, { status: 416, headers: { "Cache-Control": "private, no-store" } });
  if (!blob || blob.statusCode !== 200 || !blob.stream) return notFound();
  const contentRange = forwardRange ? blob.headers.get("content-range") : null;
  const contentLength = blob.headers.get("content-length");

  const download = new URL(request.url).searchParams.get("download") === "1";
  if (download && !contentRange) {
    await db().insert(auditEvents).values({
      organizationId, authUserId: session.user.id, action: "proposal-video.download",
      subjectType: "calculation_run", subjectId: runId, metadata: { format: parsedFormat.data },
    });
  }
  const filename = `StimaPulse_${proposalReference(runId)}_${parsedFormat.data}.mp4`;
  return new Response(blob.stream, {
    status: contentRange ? 206 : 200,
    headers: {
      ...(contentRange ? { "Content-Range": contentRange } : {}),
      ...(contentLength ? { "Content-Length": contentLength } : {}),
      "Accept-Ranges": "bytes",
      "Content-Type": "video/mp4",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
