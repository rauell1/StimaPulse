import { describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";
import { DEFAULT_SIZING_CATALOG, DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { SystemOverridesPanel } from "./sheet/system-overrides-panel";
import { QuotationPanel } from "./sheet/quotation-panel";
import { PricesMoneyPanel } from "./sheet/prices-money-panel";

type Element = ReactElement<{ children?: ReactNode }>;

function text(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join(" ");
  if (typeof node === "object" && "props" in node) {
    const el = node as Element;
    if (typeof el.type === "function") {
      return text((el.type as (props: unknown) => ReactNode)(el.props));
    }
    return text(el.props.children);
  }
  return "";
}

describe("SizingSheet panels", () => {
  const sizing = sizeSystem(DEFAULT_SIZING_REQUEST, DEFAULT_SIZING_CATALOG);

  it("marks automatic vs overridden equipment and shows Back to automatic in SystemOverridesPanel", () => {
    const baseDraft = defaultDraft();
    const autoRendered = SystemOverridesPanel({
      draft: baseDraft,
      onDraftChange: vi.fn(),
      sizing,
      sizingError: null,
      catalog: DEFAULT_SIZING_CATALOG,
      capacity: null,
    });
    const autoText = text(autoRendered);
    expect(autoText).toContain("System (automatic and override)");
    expect(autoText).toContain("Automatic");
    expect(autoText).toContain("Override");

    const overriddenDraft = {
      ...baseDraft,
      selectedInverterId: sizing.inverter.product.id,
      installedInverterUnits: 2,
    };
    const overRendered = SystemOverridesPanel({
      draft: overriddenDraft,
      onDraftChange: vi.fn(),
      sizing,
      sizingError: null,
      catalog: DEFAULT_SIZING_CATALOG,
      capacity: null,
    });
    const overText = text(overRendered);
    expect(overText).toContain("Overridden");
    expect(overText).toContain("Back to automatic");
  });

  it("renders BOM lines, extra items, VAT and cost per kWp in QuotationPanel", () => {
    const draftWithExtra = {
      ...defaultDraft(),
      quotationExtras: [
        {
          id: "item-1",
          description: "Roof walkways and handrail",
          quantity: 1,
          unit: "lot",
          unitPrice: 85_000,
          source: "Custom quotation entry",
          confidence: "estimated" as const,
        },
      ],
    };
    const rendered = QuotationPanel({
      draft: draftWithExtra,
      onDraftChange: vi.fn(),
      sizing,
    });
    const renderedText = text(rendered);
    expect(renderedText).toContain("Quotation and bill of materials");
    expect(renderedText).toContain("Subtotal before VAT");
    expect(renderedText).toContain("VAT (16%)");
    expect(renderedText).toContain("Cost per kWp of solar");
    expect(renderedText).toContain("Roof walkways and handrail");
  });

  it("renders KPLC schedule selector and loan terms in PricesMoneyPanel", () => {
    const draft = { ...defaultDraft(), debtFractionPct: 70 };
    const rendered = PricesMoneyPanel({
      draft,
      onDraftChange: vi.fn(),
      selectedTariffId: "",
      onSelectTariffId: vi.fn(),
      selectedSchedule: null,
      includeTariffAllIn: true,
      onIncludeTariffAllInChange: vi.fn(),
    });
    const renderedText = text(rendered);
    expect(renderedText).toContain("Prices and money");
    expect(renderedText).toContain("KPLC tariff schedule (EPRA gazetted)");
    expect(renderedText).toContain("Electricity price (KES per kWh)");
    expect(renderedText).toContain("Loan interest (% a year)");
    expect(renderedText).toContain("Loan term (years)");
  });
});
