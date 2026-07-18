import { describe, expect, it } from "vitest";
import { stripProhibitedDashes } from "./sanitize";

const EN_DASH = String.fromCharCode(0x2013);
const EM_DASH = String.fromCharCode(0x2014);

describe("stripProhibitedDashes", () => {
  it("replaces an em dash with a spaced hyphen", () => {
    expect(stripProhibitedDashes(`solar ${EM_DASH} storage`)).toBe(
      "solar - storage",
    );
  });

  it("replaces an en dash with a hyphen", () => {
    expect(stripProhibitedDashes(`7${EN_DASH}30 days`)).toBe("7-30 days");
  });

  it("leaves ordinary hyphens untouched", () => {
    expect(stripProhibitedDashes("well-known off-grid")).toBe(
      "well-known off-grid",
    );
  });

  it("leaves text without any dash unchanged", () => {
    expect(stripProhibitedDashes("no dashes here")).toBe("no dashes here");
  });

  it("produces output that passes a prohibited-dash scan", () => {
    const cleaned = stripProhibitedDashes(
      `a ${EM_DASH} b ${EN_DASH} c${EM_DASH}d`,
    );
    expect(new RegExp(`[${EN_DASH}${EM_DASH}]`).test(cleaned)).toBe(false);
  });
});
