import { type NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/responses";
import { baseUrlFromHeaders } from "@/lib/http/base-url";
import { subscribeSchema } from "@/features/newsletter/schemas";
import { subscribePublic } from "@/features/newsletter/service";
import { logger } from "@/lib/observability/logger";
import {
  getClientIp,
  newsletterRateLimiter,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Public newsletter sign-up (double opt-in). Accepts an email plus optional
 * category selection and emails a confirmation link. Responds identically for
 * new and already-known addresses so the endpoint never discloses whether an
 * address is on the list.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const decision = await newsletterRateLimiter.check(
    rateLimitKey("newsletter-subscribe", ip),
  );
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) {
    return tooManyRequestsResponse(decision);
  }

  let raw: unknown;
  try {
    const body = await request.text();
    if (body.length > 4_096) {
      return apiError(413, "payload_too_large", "Request body is too large.");
    }
    raw = JSON.parse(body);
  } catch {
    return apiError(400, "invalid_json", "Request body must be valid JSON.");
  }

  const parsed = subscribeSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Check the form and try again.",
    );
  }

  try {
    const result = await subscribePublic({
      email: parsed.data.email,
      categories: parsed.data.categories,
      baseUrl: baseUrlFromHeaders(request.headers),
      source: "landing",
    });
    return apiOk({ status: result.status });
  } catch (error) {
    logger.error("newsletter subscribe failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return apiError(
      502,
      "email_unavailable",
      "We couldn't send the confirmation email. Please try again shortly.",
    );
  }
}
