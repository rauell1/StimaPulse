import { describe, expect, it } from "vitest";
import { utcDayStart } from "./quota-window";

describe("utcDayStart", () => {
  it("returns UTC midnight of the same day", () => {
    const start = utcDayStart(new Date("2026-07-17T18:45:12.345Z"));
    expect(start.toISOString()).toBe("2026-07-17T00:00:00.000Z");
  });

  it("is timezone-independent (uses UTC fields, not local)", () => {
    // 00:30 UTC is still the 17th regardless of the server's locale.
    const start = utcDayStart(new Date("2026-07-17T00:30:00.000Z"));
    expect(start.toISOString()).toBe("2026-07-17T00:00:00.000Z");
  });
});
