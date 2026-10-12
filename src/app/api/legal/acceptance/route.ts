import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { platformAuditEvents } from "@/db/schema";
import { legalOperatorConfiguration } from "@/features/legal/operator";
import { legalManifest } from "@/features/legal/manifest";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";
import { apiRateLimiter, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
const action = "legal.terms.accepted";
const payloadSchema = z.object({ manifestHash: z.string().regex(/^[a-f0-9]{64}$/), termsAccepted: z.literal(true), privacyAcknowledged: z.literal(true) }).strict();
function receiptHash(metadata: unknown): string | undefined {
  const parsed = z.object({ manifestHash: z.string() }).safeParse(metadata);
  return parsed.success ? parsed.data.manifestHash : undefined;
}
const privateHeaders = { "Cache-Control": "private, no-store" };
async function latestReceipt(userId: string) {
  const rows = await db().select({ id: platformAuditEvents.id, metadata: platformAuditEvents.metadata, createdAt: platformAuditEvents.createdAt })
    .from(platformAuditEvents).where(and(eq(platformAuditEvents.authUserId, userId), eq(platformAuditEvents.action, action)))
    .orderBy(desc(platformAuditEvents.createdAt)).limit(1);
  return rows[0] ?? null;
}
export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  const { operator } = legalOperatorConfiguration(process.env);
  if (!operator) return Response.json({ configured: false, error: "Operator details are not configured. Contact support." }, { status: 503, headers: privateHeaders });
  try {
    const manifest = legalManifest(operator);
    const receipt = await latestReceipt(session.user.id);
    return Response.json({ configured: true, manifest, accepted: receiptHash(receipt?.metadata) === manifest.hash,
      acceptedAt: receipt && receiptHash(receipt.metadata) === manifest.hash ? receipt.createdAt : null }, { headers: privateHeaders });
  } catch { return Response.json({ error: "Acceptance history is unavailable." }, { status: 503, headers: privateHeaders }); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Origin rejected" }, { status: 403, headers: privateHeaders });
  const { data: session } = await auth.getSession();
  if (!session?.user) return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  const limit = await apiRateLimiter.check(`legal-acceptance:${session.user.id}`);
  if (limit.available === false) return rateLimitUnavailableResponse();
  if (!limit.allowed) return tooManyRequestsResponse(limit);
  const { operator } = legalOperatorConfiguration(process.env);
  if (!operator) return Response.json({ error: "Operator details are not configured." }, { status: 503, headers: privateHeaders });
  let payload;
  try { payload = payloadSchema.parse(JSON.parse(await readBoundedText(request, 2048))); }
  catch (error) { return Response.json({ error: "Explicit acceptance of the current documents is required." }, { status: error instanceof RequestBodyError ? error.status : 400, headers: privateHeaders }); }
  const manifest = legalManifest(operator);
  if (payload.manifestHash !== manifest.hash) return Response.json({ error: "Documents changed. Reload and review the current versions." }, { status: 409, headers: privateHeaders });
  try {
    const previous = await latestReceipt(session.user.id);
    if (previous && receiptHash(previous.metadata) === manifest.hash) return Response.json({ accepted: true, acceptedAt: previous.createdAt }, { headers: privateHeaders });
    const rows = await db().insert(platformAuditEvents).values({ authUserId: session.user.id, action,
      metadata: { manifestHash: manifest.hash, documents: manifest.documents, contentHashes: manifest.contentHashes, operator: manifest.operator,
        termsAccepted: true, privacyAcknowledged: true, emailVerified: session.user.emailVerified === true, channel: "account-settings" } })
      .returning({ createdAt: platformAuditEvents.createdAt });
    return Response.json({ accepted: true, acceptedAt: rows[0].createdAt }, { headers: privateHeaders });
  } catch { return Response.json({ error: "Acceptance was not recorded. Try again later." }, { status: 503, headers: privateHeaders }); }
}
