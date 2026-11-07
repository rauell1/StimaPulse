import { describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";

vi.mock("@/features/workspace/actions", () => ({
  updateSiteSystemsAction: vi.fn(),
  deleteSiteAction: vi.fn(),
}));
vi.mock("@/features/customers/actions", () => ({ setProjectCustomerAction: vi.fn() }));
// The element tree is inspected without rendering, so Link only needs to carry its props.
vi.mock("next/link", () => ({ default: function Link() { return null; } }));

const { ProjectCard } = await import("./project-card");
const { ProjectCustomerForm } = await import("@/features/customers/components/project-customer-form");
const { SiteSystemsForm } = await import("./site-systems-form");
const { SiteDeleteButton } = await import("./site-delete-button");

type Element = ReactElement<{ children?: ReactNode; href?: string; className?: string }>;

function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as Element;
  return [element, ...elements(element.props.children)];
}

function text(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  if (typeof node === "object" && "props" in node) return text((node as Element).props.children);
  return "";
}

const site = {
  id: "site-1",
  name: "Milking parlour",
  customerId: "customer-1",
  customerName: "Acme Dairies",
  countryCode: "KE",
  timezone: "Africa/Nairobi",
  gridEnabled: true,
  solarEnabled: true,
  evChargingEnabled: false,
  waterPumpingEnabled: false,
  scenarioCount: 0,
  createdAt: new Date(),
};

const card = (props: Partial<Parameters<typeof ProjectCard>[0]> = {}) =>
  ProjectCard({
    site,
    latest: undefined,
    marketLabel: "Kenya",
    canEdit: true,
    canDelete: true,
    customers: [{ id: "customer-1", name: "Acme Dairies" }],
    ...props,
  });

const hrefs = (node: ReactNode) => elements(node).map((element) => element.props.href).filter(Boolean);

describe("ProjectCard", () => {
  it("links the project to its customer and offers one next step", () => {
    const tree = card();
    expect(hrefs(tree)).toContain("/workspace/customers/customer-1");
    expect(text(tree)).toContain("Acme Dairies · Kenya");
    // A project with nothing saved yet starts in the Design studio.
    expect(text(tree)).toContain("Design this site");
    expect(hrefs(tree)).toContain("/workspace/studio?site=site-1");
  });

  it("shows the project's stage and the same next action as Home", () => {
    const tree = card({ latest: { id: "option-1", latestRun: null } });
    expect(text(tree)).toContain("Designed, not calculated yet");
    expect(text(tree)).toContain("Calculate the results");
    expect(hrefs(tree)).toContain("/workspace/projects/option-1#calculate");
    expect(elements(tree).some((element) => element.props.className === "journey-mini" || (typeof element.type === "function" && element.type.name === "JourneyMini"))).toBe(true);
  });

  it("keeps customer, systems and delete behind one settings disclosure", () => {
    const settings = elements(card()).find((element) => element.type === "details");
    expect(settings && text(elements(settings).find((element) => element.type === "summary"))).toBe("Project settings");
    const inside = elements(settings).map((element) => element.type);
    expect(inside).toEqual(expect.arrayContaining([ProjectCustomerForm, SiteSystemsForm, SiteDeleteButton]));
  });

  it("hides the customer link on the customer's own page and delete for non-admins", () => {
    const tree = card({ showCustomer: false, canDelete: false });
    expect(hrefs(tree)).not.toContain("/workspace/customers/customer-1");
    expect(elements(tree).map((element) => element.type)).not.toContain(SiteDeleteButton);
  });

  it("shows no settings to viewers", () => {
    expect(elements(card({ canEdit: false, canDelete: false })).some((element) => element.type === "details")).toBe(false);
  });
});
