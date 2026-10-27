import { type NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/responses";
import { baseUrlFromHeaders } from "@/lib/http/base-url";
import { joinWaitlistSchema } from "@/features/waitlist/schemas";
import { joinWaitlist } from "@/features/waitlist/service";
import { logger } from "@/lib/observability/logger";
import {
  getClientIp,
  waitlistRateLimiter,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Public early-access waitlist sign-up (double opt-in). Emails a confirmation
 * link and responds identically for new and already-known addresses so the
 * endpoint never discloses whether an address is already on the list.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const decision = await waitlistRateLimiter.check(
    rateLimitKey("waitlist-join", ip),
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

  const parsed = joinWaitlistSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Enter a valid email address.",
    );
  }

  try {
    const result = await joinWaitlist({
      email: parsed.data.email,
      baseUrl: baseUrlFromHeaders(request.headers),
      source: "landing",
    });
    return apiOk({ status: result.status });
  } catch (error) {
    logger.error("waitlist join failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return apiError(
      502,
      "email_unavailable",
      "We couldn't send the confirmation email. Please try again shortly.",
    );
  }
}
