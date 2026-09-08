import { type NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/responses";
import { logger } from "@/lib/observability/logger";
import { db } from "@/db";
import { contactRequests } from "@/db/schema/engagement";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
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

  if (typeof raw !== "object" || raw === null || !("email" in raw)) {
    return apiError(400, "invalid_input", "Enter a valid email address.");
  }
  
  const data = raw as Record<string, unknown>;

  try {
    await db().insert(contactRequests).values({
      email: String(data.email).trim().toLowerCase(),
      organizationName: data.organizationName ? String(data.organizationName).trim() : null,
      role: data.role ? String(data.role).trim() : null,
      projectLocation: data.projectLocation ? String(data.projectLocation).trim() : null,
      projectType: data.projectType ? String(data.projectType).trim() : null,
      projectStage: data.projectStage ? String(data.projectStage).trim() : null,
      mainDecision: data.mainDecision ? String(data.mainDecision).trim() : null,
      hasRfq: data.hasRfq ? String(data.hasRfq).trim() : null,
      preferredFollowUp: data.preferredFollowUp ? String(data.preferredFollowUp).trim() : null,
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
