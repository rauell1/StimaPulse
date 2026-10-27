import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  limit: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return {
    ...actual,
    contactRateLimiter: { check: mocks.limit },
  };
});

vi.mock("@/db", () => ({
  db: () => ({
    insert: () => ({ values: mocks.insert }),
  }),
}));

import { POST } from "./route";

function makeRequest(body: unknown, ip = "192.168.1.1") {
  return new NextRequest("https://stimapulse.com/api/contact", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/contact", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.limit.mockResolvedValue({ allowed: true, available: true, remaining: 4, resetAt: Date.now() + 60000 });
    mocks.insert.mockResolvedValue({});
  });

  it("enforces rate limiting and rejects with 429 when quota exceeded", async () => {
    mocks.limit.mockResolvedValue({ allowed: false, available: true, remaining: 0, resetAt: Date.now() + 30000 });
    const response = await POST(makeRequest({ email: "user@example.com" }));
    expect(response.status).toBe(429);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("rejects malformed email format with 400", async () => {
    const response = await POST(makeRequest({ email: "not-an-email" }));
    expect(response.status).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("accepts valid contact payload and inserts lowercased email", async () => {
    const response = await POST(makeRequest({
      email: "Founder@Company.COM",
      organizationName: "Test Org",
      role: "CTO",
      projectLocation: "Nairobi",
      projectType: "hotel_lodge",
      projectStage: "planning",
      mainDecision: "Solar payback period comparison",
      hasRfq: "yes",
      preferredFollowUp: "email",
    }));

    expect(response.status).toBe(200);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      email: "founder@company.com",
      organizationName: "Test Org",
      role: "CTO",
    }));
    const json = await response.json();
    expect(json.status).toBe("received");
  });
});
