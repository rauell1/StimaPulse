import { z } from "zod";
import { auth } from "@/lib/auth";
import { legalOperatorConfiguration } from "@/features/legal/operator";
import { legalManifest } from "@/features/legal/manifest";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";
import { apiRateLimiter, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
import { latestLegalReceipt, receiptHash, recordLegalAcceptance } from "@/features/legal/service";
const payloadSchema = z.object({ manifestHash: z.string().regex(/^[a-f0-9]{64}$/), termsAccepted: z.literal(true), privacyAcknowledged: z.literal(true) }).strict();
const privateHeaders = { "Cache-Control": "private, no-store" };
export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  const { operator } = legalOperatorConfiguration(process.env);
  if (!operator) return Response.json({ configured: false, error: "Operator details are not configured. Contact support." }, { status: 503, headers: privateHeaders });
  try {
    const manifest = legalManifest(operator);
    const receipt = await latestLegalReceipt(session.user.id);
    return Response.json({ configured: true, manifest, receiptExists: Boolean(receipt), accepted: receiptHash(receipt?.metadata) === manifest.hash,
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
    const acceptedAt = await recordLegalAcceptance(session.user.id, session.user.emailVerified === true, manifest, "account-settings");
    return Response.json({ accepted: true, acceptedAt }, { headers: privateHeaders });
  } catch { return Response.json({ error: "Acceptance was not recorded. Try again later." }, { status: 503, headers: privateHeaders }); }
}
