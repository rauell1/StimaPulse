import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { assessmentDrafts, sites, scenarios } from "@/db/schema";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { draftKeySchema, draftWriteSchema } from "@/features/workspace/assessment-draft";
import { writeDraftQuery } from "@/features/workspace/draft-persistence";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";
import { apiRateLimiter, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";

const headers = { "Cache-Control": "private, no-store" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });
async function owner() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return reply({ error: "Sign in to save your draft." }, 401);
  const context = await getWorkspaceContext();
  if (!context?.organization) return reply({ error: "Choose an organization first." }, 403);
  const actor = await resolveActor(session.user.id, context.organization.id);
  if (!actor || !can(actor, "scenario.create", { organizationId: context.organization.id })) return reply({ error: "You cannot edit assessments in this organization." }, 403);
  return { userId: session.user.id, organizationId: context.organization.id };
}
async function validTarget(key: string, organizationId: string, siteId?: string) {
  const [kind, id] = key.split(":");
  const rows = kind === "new"
    ? await db().select({ siteId: sites.id }).from(sites).where(and(eq(sites.id,id),eq(sites.organizationId,organizationId),isNull(sites.deletedAt))).limit(1)
    : await db().select({ siteId: scenarios.siteId }).from(scenarios).innerJoin(sites,eq(scenarios.siteId,sites.id))
        .where(and(eq(scenarios.id,id),eq(sites.organizationId,organizationId),isNull(sites.deletedAt),isNull(scenarios.deletedAt))).limit(1);
  if (!rows[0]) return false;
  if (kind === "scenario" && siteId && siteId !== rows[0].siteId) return false;
  if (!siteId) return true;
  return (await db().select({ id: sites.id }).from(sites).where(and(eq(sites.id,siteId),eq(sites.organizationId,organizationId),isNull(sites.deletedAt))).limit(1)).length > 0;
}
export async function GET(request: Request) {
  try {
    const actor = await owner(); if (actor instanceof Response) return actor;
    const parsed = draftKeySchema.safeParse(new URL(request.url).searchParams.get("key"));
    if (!parsed.success || !await validTarget(parsed.data,actor.organizationId)) return reply({ error: "That assessment was not found." },404);
    const rows = await db().select({ value: assessmentDrafts.value, revision: assessmentDrafts.revision, updatedAt: assessmentDrafts.updatedAt }).from(assessmentDrafts)
      .where(and(eq(assessmentDrafts.organizationId,actor.organizationId),eq(assessmentDrafts.authUserId,actor.userId),eq(assessmentDrafts.draftKey,parsed.data))).limit(1);
    return reply({ value: rows[0]?.value ?? null, revision: rows[0]?.revision ?? 0 });
  } catch { return reply({ error: "Draft saving is unavailable. Keep this page open and try again." },503); }
}
export async function PUT(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ error: "Request rejected." },403);
  try {
    const actor = await owner(); if (actor instanceof Response) return actor;
    const limit = await apiRateLimiter.check(`draft:${actor.userId}`);
    if (limit.available === false) return rateLimitUnavailableResponse();
    if (!limit.allowed) return tooManyRequestsResponse(limit);
    const parsed = draftWriteSchema.safeParse(JSON.parse(await readBoundedText(request,384*1024)));
    if (!parsed.success) return reply({ error: "Check your entries so we can save the draft." },400);
    if (!await validTarget(parsed.data.key,actor.organizationId,parsed.data.value.siteId)) return reply({ error: "That assessment was not found." },404);
    const result = await db().execute(writeDraftQuery(actor.organizationId,actor.userId,parsed.data.key,parsed.data.revision,parsed.data.value));
    if (!result.rows[0]) return reply({ error: "This draft changed in another tab. Reload to review the latest saved work." },409);
    return reply({ revision: result.rows[0].revision });
  } catch (error) {
    return reply({ error: "Your draft could not be saved. Keep this page open and try again." },error instanceof RequestBodyError ? error.status : error instanceof SyntaxError ? 400 : 503);
  }
}
