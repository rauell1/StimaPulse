import { describe, expect, it } from "vitest";
import { normalizeIndexColumn } from "./index-column";

describe("normalizeIndexColumn", () => {
  it("matches a drizzle expression column with the form Postgres reports", () => {
    expect(normalizeIndexColumn('lower("name")')).toBe(normalizeIndexColumn("lower(name)"));
  });

  it("leaves plain column names comparable", () => {
    expect(normalizeIndexColumn("organization_id")).toBe("organization_id");
    expect(normalizeIndexColumn('"organization_id"')).toBe("organization_id");
  });

  it("still tells different columns apart", () => {
    expect(normalizeIndexColumn("lower(name)")).not.toBe(normalizeIndexColumn("name"));
  });
});
