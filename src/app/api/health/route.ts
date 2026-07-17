import { apiOk } from "@/lib/api/responses";

/**
 * Liveness probe: answers 200 whenever the process can serve requests.
 * Deliberately checks nothing else - dependency state belongs to /api/ready.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  return apiOk({ status: "ok" });
}
