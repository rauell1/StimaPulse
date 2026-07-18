import { describe, expect, it } from "vitest";
import { accountPreferenceSchema, subscribeSchema } from "./schemas";

describe("subscribeSchema", () => {
  it("trims and lower-cases the email", () => {
    const result = subscribeSchema.parse({ email: "  User@Example.COM  " });
    expect(result.email).toBe("user@example.com");
    expect(result.categories).toEqual([]);
  });

  it("rejects an invalid email", () => {
    expect(subscribeSchema.safeParse({ email: "nope" }).success).toBe(false);
  });

  it("rejects unknown categories", () => {
    const result = subscribeSchema.safeParse({
      email: "a@b.com",
      categories: ["newsletter", "malware"],
    });
    expect(result.success).toBe(false);
  });

  it("accepts a valid subset of categories", () => {
    const result = subscribeSchema.parse({
      email: "a@b.com",
      categories: ["newsletter"],
    });
    expect(result.categories).toEqual(["newsletter"]);
  });
});

describe("accountPreferenceSchema", () => {
  it("requires a boolean subscribed flag", () => {
    expect(
      accountPreferenceSchema.safeParse({ categories: [] }).success,
    ).toBe(false);
  });

  it("accepts subscribed with categories", () => {
    const result = accountPreferenceSchema.parse({
      subscribed: true,
      categories: ["product_updates", "energy_insights"],
    });
    expect(result.subscribed).toBe(true);
    expect(result.categories).toHaveLength(2);
  });
});
