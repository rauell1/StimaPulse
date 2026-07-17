import { NextResponse } from "next/server";

/**
 * Consistent JSON envelope for API route responses. Every response carries a
 * request id so a user-visible error can be correlated with server logs
 * without exposing stack traces or internals to the client.
 */

export function newRequestId(): string {
  return crypto.randomUUID();
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
  requestId: string;
}

/** Client-safe error response. `message` must never contain internals. */
export function apiError(
  status: number,
  code: string,
  message: string,
  requestId: string = newRequestId(),
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { error: { code, message }, requestId },
    { status, headers: { "x-request-id": requestId } },
  );
}

export function apiOk<T extends Record<string, unknown>>(
  body: T,
  init?: { status?: number; requestId?: string },
): NextResponse<T & { requestId: string }> {
  const requestId = init?.requestId ?? newRequestId();
  return NextResponse.json(
    { ...body, requestId },
    { status: init?.status ?? 200, headers: { "x-request-id": requestId } },
  );
}
