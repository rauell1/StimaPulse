import { type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/responses";
import { logger } from "@/lib/observability/logger";
import { db } from "@/db";
import { contactRequests } from "@/db/schema/engagement";
import {
  getClientIp,
  contactRateLimiter,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

const contactRequestSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
  organizationName: z.string().trim().max(200).optional().nullable(),
  role: z.string().trim().max(100).optional().nullable(),
  projectLocation: z.string().trim().max(200).optional().nullable(),
  projectType: z.string().trim().max(100).optional().nullable(),
  projectStage: z.string().trim().max(100).optional().nullable(),
  mainDecision: z.string().trim().max(2000).optional().nullable(),
  hasRfq: z.string().trim().max(50).optional().nullable(),
  preferredFollowUp: z.string().trim().max(50).optional().nullable(),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const decision = await contactRateLimiter.check(
    rateLimitKey("contact-form", ip),
  );
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) {
    return tooManyRequestsResponse(decision);
  }

  let raw: unknown;
  try {
    const body = await request.text();
    if (body.length > 8192) {
      return apiError(413, "payload_too_large", "Request body is too large.");
    }
    raw = JSON.parse(body);
  } catch {
    return apiError(400, "invalid_json", "Request body must be valid JSON.");
  }

  const parsed = contactRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Enter a valid email address.",
    );
  }

  try {
    await db().insert(contactRequests).values({
      email: parsed.data.email.toLowerCase(),
      organizationName: parsed.data.organizationName || null,
      role: parsed.data.role || null,
      projectLocation: parsed.data.projectLocation || null,
      projectType: parsed.data.projectType || null,
      projectStage: parsed.data.projectStage || null,
      mainDecision: parsed.data.mainDecision || null,
      hasRfq: parsed.data.hasRfq || null,
      preferredFollowUp: parsed.data.preferredFollowUp || null,
    });
    return apiOk({ status: "received" });
  } catch (error) {
    logger.error("contact request failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return apiError(
      502,
      "submit_failed",
      "We couldn't save your request. Please try again shortly.",
    );
  }
}
