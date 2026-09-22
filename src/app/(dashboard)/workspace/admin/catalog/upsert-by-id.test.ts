import { describe, expect, it } from "vitest";
import { upsertById } from "./upsert-by-id";

interface Item {
  id: string;
  label: string;
}

const list: Item[] = [
  { id: "alpha", label: "Alpha" },
  { id: "bravo", label: "Bravo" },
];

describe("upsertById", () => {
  it("renames in place instead of leaving a duplicate behind", () => {
    const result = upsertById(list, { id: "charlie", label: "Renamed" }, "bravo");
    expect(Array.isArray(result)).toBe(true);
    const items = result as Item[];
    expect(items.map((item) => item.id)).toEqual(["alpha", "charlie"]);
    expect(items.find((item) => item.id === "bravo")).toBeUndefined();
  });

  it("updates an item whose id did not change", () => {
    const result = upsertById(list, { id: "bravo", label: "Edited" }, "bravo");
    const items = result as Item[];
    expect(items).toHaveLength(2);
    expect(items.find((item) => item.id === "bravo")?.label).toBe("Edited");
  });

  it("appends a genuinely new item", () => {
    const result = upsertById(list, { id: "delta", label: "Delta" }, undefined);
    const items = result as Item[];
    expect(items.map((item) => item.id)).toEqual(["alpha", "bravo", "delta"]);
  });

  it("refuses to create an item whose id is already taken", () => {
    const result = upsertById(list, { id: "alpha", label: "Clash" }, undefined);
    expect(result).toEqual({ error: "The id alpha is already in use." });
  });

  it("refuses to rename onto an id another item already holds", () => {
    const result = upsertById(list, { id: "alpha", label: "Clash" }, "bravo");
    expect(result).toEqual({ error: "The id alpha is already in use." });
  });

  it("refuses to update an item that is not there", () => {
    const result = upsertById(list, { id: "echo", label: "Ghost" }, "missing");
    expect(result).toEqual({ error: "No item with id missing exists to update." });
  });

  it("keeps the list sorted by id", () => {
    const result = upsertById(list, { id: "aardvark", label: "First" }, undefined);
    const items = result as Item[];
    expect(items.map((item) => item.id)).toEqual(["aardvark", "alpha", "bravo"]);
  });

  it("does not mutate the caller's list", () => {
    const original = [...list];
    upsertById(list, { id: "zulu", label: "Zulu" }, undefined);
    expect(list).toEqual(original);
  });
});
