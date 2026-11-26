import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  handleMcpRequest,
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_INFO,
  MCP_TOOLS,
} from "@/lib/mcp/server";
import { apiRateLimiter, getClientIp, rateLimitKey, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization",
};

// Public by design when MCP_SERVER_TOKEN is unset: the tools are the public
// calculators (solar sizing, KPLC tariffs, equipment catalog, battery health,
// water pumping), they read no customer data, and calls are rate limited per
// IP above. Set MCP_SERVER_TOKEN to require a bearer token.
function isAuthorized(req: Request): boolean {
  const configured = process.env.MCP_SERVER_TOKEN?.trim();
  if (!configured) return true;
  const header = req.headers.get("authorization");
  if (!header) return false;
  const token = header.startsWith("Bearer ")
    ? header.slice("Bearer ".length).trim()
    : header.trim();
  if (!token) return false;
  const a = createHash("sha256").update(configured).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

export async function GET() {
  return NextResponse.json(
    {
      name: MCP_SERVER_INFO.name,
      version: MCP_SERVER_INFO.version,
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: "http-jsonrpc-2.0",
      endpoint: "/api/mcp",
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    },
    { status: 200, headers: { ...CORS_HEADERS, "cache-control": "public, max-age=300" } },
  );
}

export async function POST(req: Request) {
  const limit = await apiRateLimiter.check(
    rateLimitKey("public-calculation", getClientIp(req.headers)),
  );
  if (limit.available === false) return rateLimitUnavailableResponse();
  if (!limit.allowed) return tooManyRequestsResponse(limit);

  if (!isAuthorized(req)) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: "Unauthorized MCP bearer token." },
      },
      { status: 401, headers: { ...CORS_HEADERS, "cache-control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(await readBoundedText(req, 256_000));
  } catch (err) {
    if (err instanceof RequestBodyError) {
      return NextResponse.json(
        { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request body too large or timed out." } },
        { status: err.status, headers: CORS_HEADERS },
      );
    }
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error." } },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const response = await handleMcpRequest(body);
  if (response === null) {
    return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
  }
  return NextResponse.json(response, {
    status: 200,
    headers: { ...CORS_HEADERS, "cache-control": "no-store" },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
