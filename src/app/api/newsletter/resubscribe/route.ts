import { type NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/responses";
import { resubscribeByToken } from "@/features/newsletter/service";

export const dynamic = "force-dynamic";

/**
 * Re-enables a previously unsubscribed address from its unsubscribe token,
 * backing the "changed your mind?" control on the unsubscribe page. The token
 * already proves possession, so no confirmation email is needed.
 */
export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await resubscribeByToken(token);
  if (result.status === "not-found") {
    return apiError(404, "not_found", "This link is no longer valid.");
  }
  return apiOk({ status: "subscribed" });
}
