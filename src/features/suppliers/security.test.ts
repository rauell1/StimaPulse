import { describe, expect, it } from "vitest";
import {
  createInvitationToken,
  hashInvitationToken,
  supplierInviteSchema,
  supplierQuoteSchema,
} from "./security";

describe("supplier exchange security", () => {
  it("normalizes validated invitation email", () => {
    expect(supplierInviteSchema.parse({ rfqId: crypto.randomUUID(), supplierEmail: " BID@Example.COM " }).supplierEmail)
      .toBe("bid@example.com");
  });

  it("stores a one-way digest rather than the bearer token", () => {
    const token = createInvitationToken();
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(hashInvitationToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashInvitationToken(token)).not.toContain(token);
  });

  it("rejects malformed and unbounded quote fields", () => {
    const base = {
      rfqId: crypto.randomUUID(), token: createInvitationToken(), currency: "KES",
      validUntil: "2030-01-01", leadTimeDays: "45", warrantyYears: "10", quoteData: "{}",
    };
    expect(supplierQuoteSchema.safeParse(base).success).toBe(true);
    expect(supplierQuoteSchema.safeParse({ ...base, quoteData: "[]" }).success).toBe(false);
    expect(supplierQuoteSchema.safeParse({ ...base, leadTimeDays: "0" }).success).toBe(false);
    expect(supplierQuoteSchema.safeParse({ ...base, currency: "BTC" }).success).toBe(false);
  });
});
