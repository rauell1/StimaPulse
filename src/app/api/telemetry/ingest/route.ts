import { NextResponse } from "next/server";
import {
  apiRateLimiter,
  getClientIp,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Telemetry ingestion endpoint.
 *
 * Direct vendor webhook ingestion is disabled until vendor API key
 * provisioning, site ownership binding, and schema mapping are operational.
 */
export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const decision = await apiRateLimiter.check(
    rateLimitKey("telemetry-ingest", ip),
  );
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) return tooManyRequestsResponse(decision);

  return NextResponse.json(
    {
      code: "NOT_IMPLEMENTED",
      message: "Telemetry ingestion is currently disabled. Vendor key provisioning is pending.",
    },
    { status: 501, headers: { "Cache-Control": "no-store" } },
  );
}
