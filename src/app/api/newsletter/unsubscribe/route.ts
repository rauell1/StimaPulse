import { NextResponse, type NextRequest } from "next/server";
import { apiOk } from "@/lib/api/responses";
import { unsubscribeByToken } from "@/features/newsletter/service";

export const dynamic = "force-dynamic";

/**
 * RFC 8058 one-click unsubscribe target. Mail clients POST here when the user
 * taps the header "Unsubscribe" control; we always answer 200 so the client
 * shows success, whether or not the token matched. Human clicks on the visible
 * footer link go to the friendly page at /newsletter/unsubscribe instead.
 */
export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  await unsubscribeByToken(token);
  return apiOk({ status: "ok" });
}

/** A GET on this URL redirects to the human-facing confirmation page. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const url = new URL("/newsletter/unsubscribe", request.nextUrl.origin);
  if (token) url.searchParams.set("token", token);
  return NextResponse.redirect(url);
}
