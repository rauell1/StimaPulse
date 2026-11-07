import { describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";

vi.mock("@/features/workspace/actions", () => ({
  createSiteAction: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useActionState: (action: unknown, initial: unknown) => [initial, action, false],
  useState: <T,>(initial: T) => [initial, () => undefined],
}));

const { NewSiteForm } = await import("./new-site-form");

type Element = ReactElement<{ children?: ReactNode; name?: string; value?: string; type?: string }>;

function findInputs(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(findInputs);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as Element;
  const matches = element.type === "input" ? [element] : [];
  return [...matches, ...findInputs(element.props.children)];
}

describe("NewSiteForm pathway and configuration", () => {
  it("has no pathway choice: every new project opens the Design studio", () => {
    const inputs = findInputs(NewSiteForm());
    expect(inputs.find((inp) => inp.props.name === "pathway")).toBeUndefined();
  });

  it("includes default systems for solar and grid", () => {
    const rendered = NewSiteForm();
    const inputs = findInputs(rendered);
    const solarInput = inputs.find((inp) => inp.props.name === "solarEnabled");
    const gridInput = inputs.find((inp) => inp.props.name === "gridEnabled");
    expect(solarInput?.props.value).toBe("on");
    expect(gridInput?.props.value).toBe("on");
  });
});
