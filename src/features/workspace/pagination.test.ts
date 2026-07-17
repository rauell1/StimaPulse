import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "./pagination";

describe("cursor pagination", () => {
  it("round-trips a cursor", () => {
    const cursor = { createdAt: "2026-07-17T10:00:00.000Z", id: "abc-123" };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it("treats malformed cursors as first page instead of throwing", () => {
    expect(decodeCursor("not-base64!!")).toBeNull();
    expect(decodeCursor(Buffer.from("{}").toString("base64url"))).toBeNull();
    expect(
      decodeCursor(
        Buffer.from(JSON.stringify({ createdAt: "not-a-date", id: "x" })).toString("base64url"),
      ),
    ).toBeNull();
    expect(decodeCursor(null)).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
    expect(decodeCursor("")).toBeNull();
  });

  it("produces URL-safe output", () => {
    const encoded = encodeCursor({
      createdAt: "2026-07-17T10:00:00.000Z",
      id: "??//++==",
    });
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
