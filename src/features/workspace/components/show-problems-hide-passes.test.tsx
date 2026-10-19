import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { EquipmentCompatibility } from "./equipment-compatibility";
import { BatteryPerformanceSummary } from "./battery-performance";
import { BomDetails } from "./bom-details";

function extractText(node: unknown): string {
  function inner(n: unknown): string {
    if (n === null || n === undefined || typeof n === "boolean") return "";
    if (typeof n === "string" || typeof n === "number") return String(n);
    if (Array.isArray(n)) return n.map(inner).join(" ");
    if (typeof n === "object" && "props" in n) {
      const element = n as { props?: { children?: unknown } };
      return inner(element.props?.children);
    }
    return "";
  }
  return inner(node).replace(/\s+/g, " ").trim();
}

function hasClassName(node: unknown, className: string): boolean {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some((child) => hasClassName(child, className));
  const element = node as { props?: { className?: string; children?: unknown } };
  if (element.props?.className?.split(/\s+/).includes(className)) return true;
  return hasClassName(element.props?.children, className);
}

describe("Show problems, hide passes: EquipmentCompatibility", () => {
  it("renders a clean confirmation and collapses passes when all checks pass", () => {
    const sizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const passSizing = {
      ...sizing,
      equipmentCompatibility: [
        { status: "pass" as const, message: "PV string voltage within inverter limits." },
        { status: "pass" as const, message: "MPPT current within operating boundaries." },
      ],
    };

    const tree = EquipmentCompatibility({ sizing: passSizing });
    const text = extractText(tree);

    expect(text).toContain("All checks passed");
    expect(text).toContain("2 checks passed");
    expect(text).toContain("PV string voltage within inverter limits.");
    expect(hasClassName(tree, "compatibility-passes-list")).toBe(true);
    expect(hasClassName(tree, "compatibility-problems-banner")).toBe(false);
  });

  it("prominently renders an alert banner when checks fail and folds passes into details", () => {
    const sizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const failSizing = {
      ...sizing,
      equipmentCompatibility: [
        { status: "fail" as const, message: "Installed PV capacity exceeds inverter rating." },
        { status: "pass" as const, message: "MPPT current within operating boundaries." },
        { status: "not-assessed" as const, message: "Battery BMS protocol needs datasheet check." },
      ],
    };

    const tree = EquipmentCompatibility({ sizing: failSizing });
    const text = extractText(tree);

    expect(text).toContain("1 check requires review");
    expect(text).toContain("Action needed before purchase");
    expect(text).toContain("Installed PV capacity exceeds inverter rating");
    expect(text).toContain("1 check passed (1 unassessed)");
    expect(text).toContain("Checks needing installer confirmation");
    expect(hasClassName(tree, "compatibility-problems-banner")).toBe(true);
    expect(hasClassName(tree, "compatibility-fails-list")).toBe(true);
    expect(hasClassName(tree, "compatibility-passes-list")).toBe(true);
  });
});

describe("Show problems, hide passes: BatteryPerformanceSummary", () => {
  it("renders positive summary and collapsible metrics when battery satisfies all requirements", () => {
    const sizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const cleanSizing = {
      ...sizing,
      batteryPerformance: {
        ...sizing.batteryPerformance!,
        powerSufficient: true,
        autonomySufficient: true,
        rechargeStatus: "sufficient" as const,
        rechargeHours: 3.5,
        daytimeLoadKw: 1.0,
        solarHours: 5.5,
        serviceLifeYears: 10,
        replacementYear: 10,
      },
    };

    const tree = BatteryPerformanceSummary({ sizing: cleanSizing });
    const text = extractText(tree);

    expect(text).toContain("All criteria met");
    expect(text).toContain("Continuous power");
    expect(text).toContain("Show battery engineering metrics");
    expect(hasClassName(tree, "battery-problems-banner")).toBe(false);
  });

  it("renders actionable warning alert when continuous power or autonomy is insufficient", () => {
    const sizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const issueSizing = {
      ...sizing,
      batteryPerformance: {
        ...sizing.batteryPerformance!,
        powerSufficient: false,
        autonomySufficient: false,
        rechargeStatus: "insufficient" as const,
        rechargeHours: null,
        daytimeLoadKw: 2.0,
        solarHours: 4.0,
        serviceLifeYears: 8,
        replacementYear: 8,
      },
    };

    const tree = BatteryPerformanceSummary({ sizing: issueSizing });
    const text = extractText(tree);

    expect(text).toContain("3 issues require review");
    expect(text).toContain("Battery sizing review needed");
    expect(text).toContain("Continuous discharge power");
    expect(text).toContain("Backup duration target not met");
    expect(text).toContain("Solar remaining after daytime loads cannot refill the battery");
    expect(hasClassName(tree, "battery-problems-banner")).toBe(true);
  });
});

describe("Show problems, hide passes: BomDetails", () => {
  it("collapses cable schedule when all cables are compliant and promotes installer warnings first", () => {
    const sizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const cleanCablesSizing = {
      ...sizing,
      cables: {
        ...sizing.cables,
        pvString: { ...sizing.cables.pvString, compliant: true },
        dcMain: { ...sizing.cables.dcMain, compliant: true },
        acOutput: { ...sizing.cables.acOutput, compliant: true },
        battery: sizing.cables.battery ? { ...sizing.cables.battery, compliant: true } : null,
      },
      warnings: ["Coastal site requires corrosion-rated fasteners."],
      constraints: ["PV uses a 1.25 DC/AC ratio."],
    };

    const tree = BomDetails({ sizing: cleanCablesSizing });
    const text = extractText(tree);

    expect(text).toContain("All 4 circuits meet IEC 60364-5-52 ampacity and voltage drop limits.");
    expect(text).toContain("Show cable engineering schedule (4 compliant runs)");
    expect(text).toContain("Items needing installer confirmation (1)");
    expect(text).toContain("Coastal site requires corrosion-rated fasteners.");
    expect(text).toContain("Sizing constraints and assumptions (1)");
    expect(hasClassName(tree, "cable-alert-banner")).toBe(false);
    expect(hasClassName(tree, "bom-warnings-block")).toBe(true);
  });

  it("shows an alert banner when a cable fails compliance checks", () => {
    const sizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const failingCableSizing = {
      ...sizing,
      cables: {
        ...sizing.cables,
        pvString: { ...sizing.cables.pvString, compliant: false },
        dcMain: { ...sizing.cables.dcMain, compliant: true },
        acOutput: { ...sizing.cables.acOutput, compliant: true },
      },
    };

    const tree = BomDetails({ sizing: failingCableSizing });
    const text = extractText(tree);

    expect(text).toContain("1 circuit exceeds allowable ampacity or voltage drop limits");
    expect(hasClassName(tree, "cable-alert-banner")).toBe(true);
  });
});
