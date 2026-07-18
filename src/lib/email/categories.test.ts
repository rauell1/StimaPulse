import { describe, expect, it } from "vitest";
import {
  EMAIL_CATEGORIES,
  isEmailCategory,
  normalizeCategories,
} from "./categories";

describe("email categories", () => {
  it("recognizes known categories only", () => {
    expect(isEmailCategory("newsletter")).toBe(true);
    expect(isEmailCategory("spam")).toBe(false);
  });

  it("normalizes to known categories in canonical order, de-duplicated", () => {
    const result = normalizeCategories([
      "newsletter",
      "product_updates",
      "newsletter",
      "unknown",
    ]);
    expect(result).toEqual(["product_updates", "newsletter"]);
  });

  it("drops everything unknown", () => {
    expect(normalizeCategories(["nope", "??"])).toEqual([]);
  });

  it("preserves the full set when all are present", () => {
    expect(normalizeCategories([...EMAIL_CATEGORIES])).toEqual([
      ...EMAIL_CATEGORIES,
    ]);
  });
});
