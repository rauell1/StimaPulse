import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  limit: vi.fn(),
  joinWaitlist: vi.fn(),
}));

vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return {
    ...actual,
    waitlistRateLimiter: { check: mocks.limit },
  };
});

vi.mock("@/lib/http/base-url", () => ({
  baseUrlFromHeaders: () => "https://stimapulse.com",
}));

vi.mock("@/features/waitlist/service", () => ({
  joinWaitlist: mocks.joinWaitlist,
}));

import { POST } from "./route";

function makeRequest(body: unknown, ip = "192.168.1.1") {
  return new NextRequest("https://stimapulse.com/api/waitlist", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/waitlist", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.limit.mockResolvedValue({ allowed: true, available: true, remaining: 4, resetAt: Date.now() + 60000 });
    mocks.joinWaitlist.mockResolvedValue({ status: "confirmation-sent" });
  });

  it("enforces rate limiting and rejects abuse with 429", async () => {
    mocks.limit.mockResolvedValue({ allowed: false, available: true, remaining: 0, resetAt: Date.now() + 30000 });
    const response = await POST(makeRequest({ email: "user@example.com" }));
    expect(response.status).toBe(429);
    expect(mocks.joinWaitlist).not.toHaveBeenCalled();
  });

  it("fails closed with 503 when rate protection is unavailable", async () => {
    mocks.limit.mockResolvedValue({ allowed: false, available: false, remaining: 0, resetAt: 0 });
    const response = await POST(makeRequest({ email: "user@example.com" }));
    expect(response.status).toBe(503);
    expect(mocks.joinWaitlist).not.toHaveBeenCalled();
  });

  it("rejects invalid or missing email format with 400", async () => {
    const invalidRes = await POST(makeRequest({ email: "not-an-email" }));
    expect(invalidRes.status).toBe(400);

    const missingRes = await POST(makeRequest({}));
    expect(missingRes.status).toBe(400);
    expect(mocks.joinWaitlist).not.toHaveBeenCalled();
  });

  it("accepts valid email and returns confirmation-sent", async () => {
    const response = await POST(makeRequest({ email: "valid@example.com" }));
    expect(response.status).toBe(200);
    expect(mocks.joinWaitlist).toHaveBeenCalledWith(
      expect.objectContaining({ email: "valid@example.com" }),
    );
    const json = await response.json();
    expect(json.status).toBe("confirmation-sent");
  });
});
