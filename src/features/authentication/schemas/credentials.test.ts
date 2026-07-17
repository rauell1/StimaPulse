import { describe, expect, it } from "vitest";
import { parseSignIn, parseSignUp } from "./credentials";

describe("parseSignIn", () => {
  it("accepts valid credentials and normalizes the email", () => {
    const result = parseSignIn({
      email: "  User@Example.COM ",
      password: "longenough",
    });
    expect(result.error).toBeUndefined();
    expect(result.data?.email).toBe("user@example.com");
  });

  it("rejects an invalid email with a human-readable message", () => {
    const result = parseSignIn({ email: "not-an-email", password: "longenough" });
    expect(result.data).toBeUndefined();
    expect(result.error).toMatch(/email/i);
  });

  it("rejects a short password", () => {
    const result = parseSignIn({ email: "a@b.co", password: "short" });
    expect(result.error).toMatch(/8/);
  });

  it("rejects missing fields without throwing", () => {
    expect(parseSignIn({}).error).toBeTruthy();
  });
});

describe("parseSignUp", () => {
  it("requires a non-empty name", () => {
    const result = parseSignUp({
      email: "a@b.co",
      password: "longenough",
      name: "   ",
    });
    expect(result.error).toMatch(/name/i);
  });

  it("accepts a complete sign-up", () => {
    const result = parseSignUp({
      email: "a@b.co",
      password: "longenough",
      name: "Amina",
    });
    expect(result.data?.name).toBe("Amina");
  });
});
