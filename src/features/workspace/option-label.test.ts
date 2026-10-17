import { describe, expect, it } from "vitest";
import { optionLabel } from "./option-label";

describe("optionLabel", () => {
  it("joins project and option names", () => {
    expect(optionLabel("Main campus", "Backup plan")).toBe("Main campus · Backup plan");
  });
  it("does not repeat a name that is the same for both", () => {
    expect(optionLabel("FRED", "FRED")).toBe("FRED");
    expect(optionLabel("Test ", "test")).toBe("test");
  });
});
