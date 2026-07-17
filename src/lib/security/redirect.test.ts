import { describe, expect, it } from "vitest";
import { resolveSafeInternalPath } from "./redirect";

describe("resolveSafeInternalPath", () => {
  it("allows plain internal paths", () => {
    expect(resolveSafeInternalPath("/workspace")).toBe("/workspace");
    expect(resolveSafeInternalPath("/projects/12?tab=cost#top")).toBe(
      "/projects/12?tab=cost#top",
    );
  });

  it("falls back for empty or missing values", () => {
    expect(resolveSafeInternalPath(null)).toBe("/workspace");
    expect(resolveSafeInternalPath(undefined)).toBe("/workspace");
    expect(resolveSafeInternalPath("")).toBe("/workspace");
  });

  it("rejects absolute external URLs", () => {
    expect(resolveSafeInternalPath("https://evil.example")).toBe("/workspace");
    expect(resolveSafeInternalPath("http://evil.example/x")).toBe("/workspace");
  });

  it("rejects protocol-relative URLs", () => {
    expect(resolveSafeInternalPath("//evil.example")).toBe("/workspace");
    expect(resolveSafeInternalPath("//evil.example/path")).toBe("/workspace");
  });

  it("rejects backslash smuggling", () => {
    expect(resolveSafeInternalPath("/\\evil.example")).toBe("/workspace");
    expect(resolveSafeInternalPath("\\\\evil.example")).toBe("/workspace");
  });

  it("rejects scheme-prefixed values", () => {
    expect(resolveSafeInternalPath("javascript:alert(1)")).toBe("/workspace");
    expect(resolveSafeInternalPath("mailto:a@b.c")).toBe("/workspace");
  });

  it("honors a custom fallback", () => {
    expect(resolveSafeInternalPath("https://evil.example", "/home")).toBe(
      "/home",
    );
  });
});
