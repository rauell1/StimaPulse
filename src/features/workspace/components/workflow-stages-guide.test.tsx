import { describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";

vi.mock("next/link", () => ({
  default: function Link({ children, href, className }: { children: ReactNode; href: string; className?: string }) {
    return { type: "a", props: { href, className, children } };
  },
}));

const { WorkflowStagesGuide } = await import("./workflow-stages-guide");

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
  if (Array.isArray(node)) return node.map(text).join(" ");
  if (typeof node === "object" && "props" in node) return text((node as Element).props.children);
  return "";
}

describe("WorkflowStagesGuide", () => {
  it("renders both workflow stages clearly with stage 1 and stage 2", () => {
    const rendered = WorkflowStagesGuide({
      scenarioId: "sc-123",
      hasDraft: true,
      hasAuthoritativeRun: false,
      hasEstimate: true,
      inFlight: false,
      proposalHref: null,
      canCalculate: true,
    });

    const renderedText = text(rendered);
    expect(renderedText).toContain("Visual Design & Quick Quote");
    expect(renderedText).toContain("Bankable Assessment & Proposal");
    expect(renderedText).toContain("Steps 1-2: Design & Details");
    expect(renderedText).toContain("Steps 3-5: Results, Proposal & Quotes");
    expect(renderedText).toContain("Open in Studio");
    expect(renderedText).toContain("Calculate Bankable Results");
  });

  it("links directly to the proposal when authoritative run is completed", () => {
    const rendered = WorkflowStagesGuide({
      scenarioId: "sc-123",
      hasDraft: true,
      hasAuthoritativeRun: true,
      hasEstimate: true,
      inFlight: false,
      proposalHref: "/workspace/projects/sc-123/proposal/run-456",
      canCalculate: true,
    });

    const renderedText = text(rendered);
    expect(renderedText).toContain("Bankable Proposal Ready");
    expect(renderedText).toContain("Open Client Proposal");

    const allEls = elements(rendered);
    const proposalLink = allEls.find((el) => el.props?.href === "/workspace/projects/sc-123/proposal/run-456");
    expect(proposalLink).toBeDefined();
  });

  it("shows calculating state during in-flight runs", () => {
    const rendered = WorkflowStagesGuide({
      scenarioId: "sc-123",
      hasDraft: true,
      hasAuthoritativeRun: false,
      hasEstimate: true,
      inFlight: true,
      proposalHref: null,
      canCalculate: true,
    });

    const renderedText = text(rendered);
    expect(renderedText).toContain("Calculating");
  });
});
