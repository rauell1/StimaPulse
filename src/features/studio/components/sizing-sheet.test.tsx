import { describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";
import { DEFAULT_SIZING_CATALOG, DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { SystemOverridesPanel } from "./sheet/system-overrides-panel";
import { QuotationPanel } from "./sheet/quotation-panel";
import { PricesMoneyPanel } from "./sheet/prices-money-panel";
import { ScenarioNotebookPanel } from "./sheet/scenario-notebook-panel";
import { sheetTabToStep, stepToSheetTab } from "../state-machines";
import { LOAD_PRESETS, presetCurve } from "../load-presets";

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

  it("renders pinned scenarios side by side in ScenarioNotebookPanel", () => {
    const commercial = LOAD_PRESETS[0]!;
    const rendered = ScenarioNotebookPanel({
      scenarios: [
        {
          id: "scn-1",
          label: "Daytime solar only",
          createdAt: "2026-11-08T12:00:00Z",
          dailyKwh: 220,
          peakKw: 27.3,
          pvKwp: 45.2,
          panelCount: 73,
          batteryKwh: 0,
          inverterKw: 40,
          totalCostMajor: 4_100_000,
          savingsYear1Minor: 120_000_000,
          paybackYears: 3.4,
          npvMinor: 380_000_000,
          grade: "A",
          draft: defaultDraft(),
          load: {
            presetId: "commercial",
            kwByHour: presetCurve(commercial),
            growthPctPerYear: 3,
            designYears: 0,
          },
        },
      ],
      onPinCurrent: vi.fn(),
      onRestore: vi.fn(),
      onRemove: vi.fn(),
      canPin: true,
      currency: "KES",
      money: minor => `KES ${Math.round(minor / 100).toLocaleString("en-KE")}`,
    });
    const renderedText = text(rendered);
    expect(renderedText).toContain("Scenario notebook (compare options)");
    expect(renderedText).toContain("Daytime solar only");
    expect(renderedText).toContain("45.2 kWp");
    expect(renderedText).toContain("Load");
  });

  it("synchronizes StudioStepId and SizingSheetTab bidirectionally across 5 stages", () => {
    expect(stepToSheetTab("project-setup")).toBe("site-demand");
    expect(stepToSheetTab("load-profile")).toBe("site-demand");
    expect(stepToSheetTab("solar-resource")).toBe("solar-resource");
    expect(stepToSheetTab("system-design")).toBe("system-design");
    expect(stepToSheetTab("financial-model")).toBe("tariffs-quotation");
    expect(stepToSheetTab("simulation")).toBe("simulation-sld");
    expect(stepToSheetTab("results")).toBe("simulation-sld");

    expect(sheetTabToStep("site-demand", "financial-model")).toBe("project-setup");
    expect(sheetTabToStep("site-demand", "load-profile")).toBe("load-profile");
    expect(sheetTabToStep("solar-resource", "project-setup")).toBe("solar-resource");
    expect(sheetTabToStep("system-design", "project-setup")).toBe("system-design");
    expect(sheetTabToStep("tariffs-quotation", "project-setup")).toBe("financial-model");
    expect(sheetTabToStep("simulation-sld", "project-setup")).toBe("simulation");
    expect(sheetTabToStep("simulation-sld", "results")).toBe("results");

    // Legacy tab aliases remain backward compatible
    expect(sheetTabToStep("system", "financial-model")).toBe("system-design");
    expect(sheetTabToStep("financials", "project-setup")).toBe("financial-model");
    expect(sheetTabToStep("simulation", "results")).toBe("results");
    expect(sheetTabToStep("all", "solar-resource")).toBe("solar-resource");
  });
});
