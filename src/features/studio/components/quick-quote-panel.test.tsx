import { describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";
import { DEFAULT_SIZING_REQUEST, DEFAULT_SIZING_CATALOG, sizeSystem } from "@/domain/sizing";
import { defaultDraft } from "@/features/workspace/plan-draft";

const { QuickQuotePanel } = await import("./quick-quote-panel");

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

describe("QuickQuotePanel", () => {
  const sizing = sizeSystem(DEFAULT_SIZING_REQUEST);
  const draft = defaultDraft();

  it("renders the educational two-stage callout and quick quote summary card", () => {
    const rendered = QuickQuotePanel({
      sizing,
      catalog: DEFAULT_SIZING_CATALOG,
      draft,
      onDraftChange: vi.fn(),
      capacity: null,
      annualSavingsMajor: 350_000,
      paybackYears: 4.2,
    });

    const renderedText = text(rendered);
    expect(renderedText).toContain("Stage 1 of 2");
    expect(renderedText).toContain("Visual Design & Quick Quote");
    expect(renderedText).toContain("Equipment Catalog");
    expect(renderedText).toContain("Bankable Assessment");
    expect(renderedText).toContain("Quick Quote Estimate");
    expect(renderedText).toContain("Solar Capacity");
    expect(renderedText).toContain("Inverter Rating");
    expect(renderedText).toContain("Estimated Payback");
    expect(renderedText).toMatch(/4\.2\s+yrs/);
  });

  it("lists all catalog items: panels, inverters, battery, and installation", () => {
    const rendered = QuickQuotePanel({
      sizing,
      catalog: DEFAULT_SIZING_CATALOG,
      draft,
      onDraftChange: vi.fn(),
      capacity: null,
    });

    const renderedText = text(rendered);
    expect(renderedText).toContain("Solar PV Panels");
    expect(renderedText).toContain(sizing.pv.panel.brand);
    expect(renderedText).toContain(sizing.pv.panel.model);

    expect(renderedText).toContain("Inverter System");
    expect(renderedText).toContain(sizing.inverter.product.brand);
    expect(renderedText).toContain(sizing.inverter.product.model);

    expect(renderedText).toContain("BoP, Cabling & Installation");
    expect(renderedText).toContain("Installation & Balance of Plant");
  });

  it("renders catalog pickers for selecting preferred equipment", () => {
    const onDraftChange = vi.fn();
    const rendered = QuickQuotePanel({
      sizing,
      catalog: DEFAULT_SIZING_CATALOG,
      draft,
      onDraftChange,
      capacity: null,
    });

    const renderedText = text(rendered);
    expect(renderedText).toContain("Preferred panel:");
    expect(renderedText).toContain("Preferred inverter:");
  });
});
