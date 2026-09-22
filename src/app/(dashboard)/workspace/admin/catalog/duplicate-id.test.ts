import { describe, expect, it } from "vitest";
import { suggestDuplicateId } from "./duplicate-id";

describe("suggestDuplicateId", () => {
  it("appends -copy when that is free", () => {
    expect(suggestDuplicateId("deye-hv-60", ["deye-hv-60"])).toBe("deye-hv-60-copy");
  });

  it("numbers the suggestion when -copy is taken", () => {
    expect(
      suggestDuplicateId("deye-hv-60", ["deye-hv-60", "deye-hv-60-copy"]),
    ).toBe("deye-hv-60-copy-2");
  });

  it("keeps counting past several copies", () => {
    const existing = [
      "deye-hv-60",
      "deye-hv-60-copy",
      "deye-hv-60-copy-2",
      "deye-hv-60-copy-3",
    ];
    expect(suggestDuplicateId("deye-hv-60", existing)).toBe("deye-hv-60-copy-4");
  });

  it("never suggests an id that is already taken", () => {
    const existing = ["a", "a-copy", "a-copy-2", "a-copy-3", "a-copy-4"];
    expect(existing).not.toContain(suggestDuplicateId("a", existing));
  });

  it("works when the catalog is empty", () => {
    expect(suggestDuplicateId("solo", [])).toBe("solo-copy");
  });
});
