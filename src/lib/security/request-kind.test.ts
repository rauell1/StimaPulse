import { describe, expect, it } from "vitest";
import { isRscOrActionRequest } from "./request-kind";

describe("isRscOrActionRequest", () => {
  it("detects RSC navigation and prefetch requests", () => {
    expect(isRscOrActionRequest(new Headers({ RSC: "1" }))).toBe(true);
    expect(
      isRscOrActionRequest(new Headers({ "next-router-prefetch": "1" })),
    ).toBe(true);
    expect(
      isRscOrActionRequest(new Headers({ "next-router-state-tree": "%5B%22%22%5D" })),
    ).toBe(true);
  });

  it("detects Server Action requests", () => {
    expect(
      isRscOrActionRequest(new Headers({ "Next-Action": "abc123" })),
    ).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isRscOrActionRequest(new Headers({ "nExT-aCtIoN": "x" }))).toBe(true);
  });

  it("treats a plain document navigation as not RSC/action", () => {
    const docHeaders = new Headers({
      accept: "text/html",
      "user-agent": "Mozilla/5.0",
    });
    expect(isRscOrActionRequest(docHeaders)).toBe(false);
  });
});
