import { NextResponse } from "next/server";
import { SAFARICHARGE_OPENAPI_SPEC } from "@/lib/api/openapi-spec";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(SAFARICHARGE_OPENAPI_SPEC, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, OPTIONS",
      "cache-control": "public, max-age=3600, s-maxage=3600",
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "Content-Type, Authorization",
    },
  });
}
