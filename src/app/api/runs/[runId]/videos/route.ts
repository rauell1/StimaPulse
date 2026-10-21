import { z } from "zod";
import { auth } from "@/lib/auth";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { getDocumentBrand } from "@/features/workspace/document-brand";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { effectivePlan, PLANS } from "@/lib/billing/plans";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";
import { apiRateLimiter, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
import { createRunVideos, listRunVideos, proposalVideosEnabled, runCustomerName, VIDEO_FORMATS } from "@/features/proposal-videos/service";
import { buildProposalVideoVariables, videoReadiness } from "@/features/proposal-videos/variables";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });

async function resolveRequest(params: Promise<{ runId: string }>, action: "report.read" | "report.generate") {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { ok: false as const, response: reply({ error: "Sign in first." }, 401) };
  const context = await getWorkspaceContext();
  if (!context?.organization) return { ok: false as const, response: reply({ error: "Choose an organization first." }, 403) };
  const organizationId = context.organization.id;
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, action, { organizationId })) return { ok: false as const, response: reply({ error: "You do not have permission to use proposal videos." }, 403) };
  const { runId } = await params;
  if (!z.uuid().safeParse(runId).success) return { ok: false as const, response: reply({ error: "Assessment not found." }, 404) };
  return { ok: true as const, session, organizationId, actor, runId };
}

export async function GET(_request: Request, { params }: { params: Promise<{ runId: string }> }) {
  const resolved = await resolveRequest(params, "report.read");
  if (!resolved.ok) return resolved.response;
  return reply({ enabled: proposalVideosEnabled(), videos: await listRunVideos(resolved.organizationId, resolved.runId) });
}

const createSchema = z.object({ formats: z.array(z.enum(VIDEO_FORMATS)).min(1).max(2) });

export async function POST(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ error: "Request rejected." }, 403);
  const resolved = await resolveRequest(params, "report.generate");
  if (!resolved.ok) return resolved.response;
  const { session, organizationId, actor, runId } = resolved;
  if (!proposalVideosEnabled()) return reply({ error: "Proposal videos are not available yet." }, 503);
  if (effectivePlan(actor) === "free") return reply({ error: "Proposal videos are included with Pro. Request an upgrade from Plan and usage." }, 403);

  let formats: (typeof VIDEO_FORMATS)[number][];
  try {
    formats = [...new Set(createSchema.parse(JSON.parse(await readBoundedText(request, 1_000))).formats)];
  } catch (error) {
    if (error instanceof RequestBodyError) return reply({ error: "Request too large." }, 413);
    return reply({ error: "Choose vertical, landscape or both." }, 400);
  }

  const run = await getRunRecord(organizationId, runId);
  if (!run) return reply({ error: "Assessment not found." }, 404);
  const readiness = videoReadiness(run);
  if (!readiness.ready) return reply({ error: readiness.reason }, 409);

  try {
    const limit = await apiRateLimiter.check(`proposal-video:${organizationId}`);
    if (!limit.allowed) return tooManyRequestsResponse(limit);
  } catch { return rateLimitUnavailableResponse(); }

  const brand = await getDocumentBrand(organizationId);
  const variables = buildProposalVideoVariables(run, {
    customerName: await runCustomerName(organizationId, runId),
    senderName: session.user.name?.trim() || brand?.name || run.organizationName,
    senderContact: brand?.contactEmail?.trim() || session.user.email,
  });
  const outcomes = await createRunVideos({
    organizationId, runId, authUserId: session.user.id, formats, variables,
    monthlyLimit: PLANS[effectivePlan(actor)].proposalVideosPerMonth,
  });
  const videos = await listRunVideos(organizationId, runId);
  const problem = outcomes.find((outcome) => outcome.outcome === "quota" || outcome.outcome === "failed");
  if (problem && "message" in problem && !outcomes.some((outcome) => outcome.outcome === "started")) {
    return reply({ error: problem.message, videos }, problem.outcome === "quota" ? 429 : 502);
  }
  return reply({ enabled: true, videos }, 202);
}
