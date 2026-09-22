import { describe, expect, it } from "vitest";
import { adjustPrices } from "./adjust-prices";

interface Priced {
  id: string;
  price: number;
  bduPrice?: number;
}

const items: Priced[] = [
  { id: "a", price: 100 },
  { id: "b", price: 250.5 },
  { id: "c", price: 1000 },
];

function ok(result: ReturnType<typeof adjustPrices<Priced>>) {
  if ("error" in result) throw new Error(`unexpected error: ${result.error}`);
  return result;
}

describe("adjustPrices", () => {
  it("raises only the selected items", () => {
    const result = ok(adjustPrices(items, ["a", "c"], 10, ["price"]));
    expect(result.adjusted).toBe(2);
    expect(result.items.map((item) => item.price)).toEqual([110, 250.5, 1100]);
  });

  it("applies a reduction", () => {
    const result = ok(adjustPrices(items, ["c"], -25, ["price"]));
    expect(result.items.find((item) => item.id === "c")?.price).toBe(750);
  });

  it("rounds to two decimals rather than accumulating float dust", () => {
    const result = ok(adjustPrices(items, ["b"], 8, ["price"]));
    // 250.5 * 1.08 is 270.54000000000002 in binary floating point.
    expect(result.items.find((item) => item.id === "b")?.price).toBe(270.54);
  });

  it("scales every named field, so a battery BDU moves with its battery", () => {
    const batteries: Priced[] = [{ id: "x", price: 200, bduPrice: 50 }];
    const result = ok(adjustPrices(batteries, ["x"], 10, ["price", "bduPrice"]));
    expect(result.items[0]).toMatchObject({ price: 220, bduPrice: 55 });
  });

  it("leaves unselected items untouched by identity", () => {
    const result = ok(adjustPrices(items, ["a"], 10, ["price"]));
    expect(result.items[1]).toBe(items[1]);
  });

  it("does not mutate the input list", () => {
    const before = structuredClone(items);
    adjustPrices(items, ["a", "b", "c"], 50, ["price"]);
    expect(items).toEqual(before);
  });

  it("refuses a zero change", () => {
    expect(adjustPrices(items, ["a"], 0, ["price"])).toEqual({
      error: "A 0% change would leave every price as it is.",
    });
  });

  it("refuses a non-numeric change", () => {
    expect(adjustPrices(items, ["a"], Number.NaN, ["price"])).toEqual({
      error: "Enter a percentage change.",
    });
  });

  it("refuses an implausible swing in either direction", () => {
    expect(adjustPrices(items, ["a"], -95, ["price"])).toHaveProperty("error");
    expect(adjustPrices(items, ["a"], 5000, ["price"])).toHaveProperty("error");
  });

  it("refuses an empty selection", () => {
    expect(adjustPrices(items, [], 10, ["price"])).toEqual({
      error: "Select at least one item to adjust.",
    });
  });

  it("refuses an id that is not in the catalog", () => {
    expect(adjustPrices(items, ["a", "ghost"], 10, ["price"])).toEqual({
      error: "No item with id ghost exists to adjust.",
    });
  });

  it("never produces a negative price at the lower bound", () => {
    const result = ok(adjustPrices(items, ["a"], -90, ["price"]));
    expect(result.items[0]!.price).toBeGreaterThanOrEqual(0);
  });
});
