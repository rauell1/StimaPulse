import { describe, expect, it } from "vitest";
import { joinWaitlistSchema } from "./schemas";

describe("joinWaitlistSchema", () => {
  it("trims and lower-cases the email", () => {
    const result = joinWaitlistSchema.parse({ email: "  User@Example.COM  " });
    expect(result.email).toBe("user@example.com");
  });

  it("rejects an invalid email", () => {
    expect(joinWaitlistSchema.safeParse({ email: "nope" }).success).toBe(false);
  });

  it("rejects a missing email", () => {
    expect(joinWaitlistSchema.safeParse({}).success).toBe(false);
  });
});
