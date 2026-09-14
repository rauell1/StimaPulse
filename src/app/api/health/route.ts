import { apiOk } from "@/lib/api/responses";

/**
 * Liveness probe: answers 200 whenever the process can serve requests.
 * Deliberately checks nothing else - dependency state belongs to /api/ready.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const response = apiOk({ status: "ok", commit: process.env.APP_BUILD_SHA || null });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
