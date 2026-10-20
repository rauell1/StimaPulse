import { describe, expect, it } from "vitest";
import { isDestinationActive } from "./nav-active";

const equipment = {
  href: "/workspace/equipment",
  label: "Equipment",
  description: "",
  also: ["/workspace/admin/catalog", "/workspace/microinverters"],
};

describe("isDestinationActive", () => {
  it("marks Equipment active on every equipment tab route", () => {
    for (const path of ["/workspace/equipment", "/workspace/admin/catalog", "/workspace/microinverters"]) {
      expect(isDestinationActive(equipment, path)).toBe(true);
    }
  });

  it("does not match unrelated or similarly named routes", () => {
    expect(isDestinationActive(equipment, "/workspace/admin")).toBe(false);
    expect(isDestinationActive(equipment, "/workspace/equipmentx")).toBe(false);
    expect(isDestinationActive(equipment, "/workspace/decisions")).toBe(false);
  });

  it("treats quotes and costs as part of Projects", () => {
    const projects = { href: "/workspace/projects", label: "Projects", description: "", also: ["/workspace/decisions"] };
    expect(isDestinationActive(projects, "/workspace/decisions")).toBe(true);
    expect(isDestinationActive(projects, "/workspace/decisions/optimization/abc")).toBe(true);
  });

  it("keeps exact destinations exact", () => {
    const home = { href: "/workspace", label: "Home", description: "", exact: true };
    expect(isDestinationActive(home, "/workspace")).toBe(true);
    expect(isDestinationActive(home, "/workspace/projects")).toBe(false);
  });

  it("activates Quick quote and Full assessment on their respective routes", () => {
    const quickQuote = { href: "/workspace/quick-sizing", label: "Quick quote", description: "" };
    const fullAssessment = { href: "/workspace/plan", label: "Full assessment", description: "" };
    expect(isDestinationActive(quickQuote, "/workspace/quick-sizing")).toBe(true);
    expect(isDestinationActive(quickQuote, "/workspace/plan")).toBe(false);
    expect(isDestinationActive(fullAssessment, "/workspace/plan")).toBe(true);
    expect(isDestinationActive(fullAssessment, "/workspace/quick-sizing")).toBe(false);
  });

  it("keeps Customers active on a customer's own page", () => {
    const customers = { href: "/workspace/customers", label: "Customers", description: "" };
    expect(isDestinationActive(customers, "/workspace/customers")).toBe(true);
    expect(isDestinationActive(customers, "/workspace/customers/3f6c2b1e-0000-4000-8000-000000000000")).toBe(true);
    expect(isDestinationActive(customers, "/workspace/projects")).toBe(false);
  });
});
