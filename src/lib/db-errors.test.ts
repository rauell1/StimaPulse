import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "./db-errors";

describe("isUniqueViolation", () => {
  it("detects 23505 with constraint in Drizzle wrapped cause", () => {
    const error = Object.assign(new Error("query failed"), {
      cause: { code: "23505", constraint: "sites_org_name_unique" },
    });
    expect(isUniqueViolation(error, "sites_org_name_unique")).toBe(true);
    expect(isUniqueViolation(error, "other_constraint")).toBe(false);
  });

  it("detects 23505 with constraint directly on NeonDbError (e.g. batch calls)", () => {
    const error = Object.assign(
      new Error('duplicate key value violates unique constraint "sites_org_name_unique"'),
      { code: "23505", constraint: "sites_org_name_unique" },
    );
    expect(isUniqueViolation(error, "sites_org_name_unique")).toBe(true);
    expect(isUniqueViolation(error, "customers_org_name_unique")).toBe(false);
  });

  it("detects constraint name in error message when code is 23505", () => {
    const error = Object.assign(
      new Error('duplicate key value violates unique constraint "sites_org_name_unique"'),
      { code: "23505" },
    );
    expect(isUniqueViolation(error, "sites_org_name_unique")).toBe(true);
  });

  it("detects any unique violation when constraint is omitted", () => {
    const error = Object.assign(new Error("duplicate"), { code: "23505" });
    expect(isUniqueViolation(error)).toBe(true);
  });

  it("returns false for non-unique-violation errors", () => {
    const error = Object.assign(new Error("connection timeout"), { code: "ETIMEDOUT" });
    expect(isUniqueViolation(error, "sites_org_name_unique")).toBe(false);
    expect(isUniqueViolation(error)).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });
});
