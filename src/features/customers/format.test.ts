import { describe, expect, it } from "vitest";
import { contactLine, projectCountLabel } from "./format";

describe("customer formatting", () => {
  it("joins only the contact details that exist", () => {
    expect(contactLine({ contactName: "Jane", phone: null, email: "jane@acme.co.ke" })).toBe("Jane · jane@acme.co.ke");
    expect(contactLine({ contactName: null, phone: null, email: null })).toBe("");
  });

  it("counts projects in plain words", () => {
    expect(projectCountLabel(0)).toBe("No projects yet");
    expect(projectCountLabel(1)).toBe("1 project");
    expect(projectCountLabel(3)).toBe("3 projects");
  });
});
