import { createElement, isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

// Render the first frame without a DOM: state keeps its initial value, effects wait.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: <T,>(initial: T) => [initial, () => undefined],
  useEffect: () => undefined,
}));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children) }));
const { ProposalVideoPanel } = await import("./proposal-video-panel");

/** Visible text plus link targets, flattened for assertions. */
function read(node: ReactNode): string[] {
  if (typeof node === "string" || typeof node === "number") return [String(node)];
  if (Array.isArray(node)) return node.flatMap(read);
  if (!isValidElement<{ children?: ReactNode; href?: string }>(node)) return [];
  if (typeof node.type === "function") return read((node.type as (props: unknown) => ReactNode)(node.props));
  return [...(node.props.href ? [`href=${node.props.href}`] : []), ...read(node.props.children)];
}
const render = (props: { blockedReason: string | null }) =>
  read(ProposalVideoPanel({ runId: "22222222-2222-4222-8222-222222222222", ...props })).join(" ");

describe("proposal video panel", () => {
  it("offers both formats and one button to every organization", () => {
    const text = render({ blockedReason: null });
    expect(text).toContain("Proposal video");
    expect(text).toContain("Vertical");
    expect(text).toContain("Landscape");
    expect(text).toContain("Create video");
  });

  it("explains why a run cannot become a video", () => {
    const text = render({ blockedReason: "Add electricity prices and calculate again before creating a video." });
    expect(text).toContain("Add electricity prices");
    expect(text).not.toContain("Create video");
  });
});
