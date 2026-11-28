import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing";
import { defaultDraft, resolveAutomaticDraft } from "@/features/workspace/plan-draft";
import { KENYA_AVERAGE_SOURCE } from "./sheet-helpers";
import {
  resetAllEquipmentOverrides,
  resolveEquipmentOverrideMachine,
  resolveSheetParameterStatus,
  resolveStudioCalculationState,
  resolveStudioSunshineState,
} from "./state-machines";

describe("studio state machines", () => {
  const baseDraft = defaultDraft();
  const sampleSizing = resolveAutomaticDraft(baseDraft, DEFAULT_SIZING_CATALOG).sizing;

  it("resolves all 7 calculation machine phases deterministically", () => {
    expect(
      resolveStudioCalculationState({
        hudSized: false,
        sizing: sampleSizing,
        sizingError: null,
        run: null,
        runError: null,
        running: false,
        stale: false,
        canRun: true,
      }),
    ).toMatchObject({
      phase: "awaiting-power-use",
      pillState: "idle",
      badgeLabel: "After power use",
      canSimulate: false,
    });

    expect(
      resolveStudioCalculationState({
        hudSized: true,
        sizing: null,
        sizingError: "No compatible inverter",
        run: null,
        runError: null,
        running: false,
        stale: false,
        canRun: false,
      }),
    ).toMatchObject({
      phase: "sizing-invalid",
      pillState: "error",
      badgeLabel: "Needs attention",
      errorMessage: "No compatible inverter",
    });

    expect(
      resolveStudioCalculationState({
        hudSized: true,
        sizing: sampleSizing,
        sizingError: null,
        run: null,
        runError: null,
        running: true,
        stale: false,
        canRun: true,
      }),
    ).toMatchObject({
      phase: "calculating",
      pillState: "busy",
      badgeLabel: "Updating...",
      ctaLabel: "Calculating...",
    });

    expect(
      resolveStudioCalculationState({
        hudSized: true,
        sizing: sampleSizing,
        sizingError: null,
        run: null,
        runError: "Simulation failed",
        running: false,
        stale: false,
        canRun: true,
      }),
    ).toMatchObject({
      phase: "simulation-failed",
      pillState: "error",
      badgeLabel: "Needs attention",
      ctaLabel: "Calculate again",
    });

    expect(
      resolveStudioCalculationState({
        hudSized: true,
        sizing: sampleSizing,
        sizingError: null,
        run: {} as never,
        runError: null,
        running: false,
        stale: true,
        canRun: true,
      }),
    ).toMatchObject({
      phase: "stale",
      pillState: "busy",
      badgeLabel: "Inputs changed",
      isUpToDate: false,
    });

    expect(
      resolveStudioCalculationState({
        hudSized: true,
        sizing: sampleSizing,
        sizingError: null,
        run: {} as never,
        runError: null,
        running: false,
        stale: false,
        canRun: true,
      }),
    ).toMatchObject({
      phase: "up-to-date",
      pillState: "ready",
      badgeLabel: "Up to date",
      isUpToDate: true,
    });

    expect(
      resolveStudioCalculationState({
        hudSized: true,
        sizing: sampleSizing,
        sizingError: null,
        run: null,
        runError: null,
        running: false,
        stale: false,
        canRun: true,
      }),
    ).toMatchObject({
      phase: "ready-to-simulate",
      pillState: "idle",
      badgeLabel: "Ready to calculate",
      canSimulate: true,
    });
  });

  it("resolves sunshine provenance and county fetch states cleanly", () => {
    expect(resolveStudioSunshineState({ solarSource: null }, null)).toMatchObject({
      phase: "unconfirmed-default",
      isConfirmed: false,
      isLoading: false,
    });

    expect(
      resolveStudioSunshineState({ solarSource: null }, { state: "loading", county: "Kisumu" }),
    ).toMatchObject({
      phase: "loading-county",
      isConfirmed: false,
      isLoading: true,
      countyName: "Kisumu",
    });

    expect(
      resolveStudioSunshineState({ solarSource: null }, { state: "failed", county: "Kisumu" }),
    ).toMatchObject({
      phase: "county-failed",
      isConfirmed: false,
      isLoading: false,
      countyName: "Kisumu",
    });

    expect(resolveStudioSunshineState({ solarSource: KENYA_AVERAGE_SOURCE }, null)).toMatchObject({
      phase: "confirmed-average",
      isConfirmed: true,
    });

    expect(
      resolveStudioSunshineState({ solarSource: "NASA POWER, Kisumu (Kisumu County)" }, null),
    ).toMatchObject({
      phase: "county-satellite",
      isConfirmed: true,
    });

    expect(resolveStudioSunshineState({ solarSource: "NASA POWER (-0.0917, 34.7680)" }, null)).toMatchObject({
      phase: "site-satellite",
      isConfirmed: true,
    });

    expect(resolveStudioSunshineState({ solarSource: "user-input" }, null)).toMatchObject({
      phase: "manual-override",
      isConfirmed: true,
    });
  });

  it("tracks equipment override modes and resets all subsystems atomically", () => {
    expect(resolveEquipmentOverrideMachine(baseDraft)).toMatchObject({
      mode: "all-automatic",
      overriddenCount: 0,
      anyOverridden: false,
    });

    const partial = resolveEquipmentOverrideMachine({
      ...baseDraft,
      installedPanelCount: 40,
    });
    expect(partial.mode).toBe("partially-overridden");
    expect(partial.overriddenCount).toBe(1);
    expect(partial.pv.badgeLabel).toBe("Overridden");
    expect(partial.inverter.badgeLabel).toBe("Automatic");

    const full = resolveEquipmentOverrideMachine({
      ...baseDraft,
      installedInverterUnits: 2,
      installedPanelCount: 40,
      installedBatteryBanks: 2,
    });
    expect(full.mode).toBe("fully-overridden");
    expect(full.overriddenCount).toBe(3);

    const reset = resolveEquipmentOverrideMachine({
      ...baseDraft,
      installedInverterUnits: 2,
      installedPanelCount: 40,
      installedBatteryBanks: 2,
      ...resetAllEquipmentOverrides(),
    });
    expect(reset.mode).toBe("all-automatic");
    expect(reset.anyOverridden).toBe(false);
  });

  it("evaluates PVsyst parameter checklist and HOMER action banner", () => {
    const sunshineState = resolveStudioSunshineState(
      { ...baseDraft, solarSource: "NASA POWER satellite (Nairobi County)" },
      null,
    );
    const calculationReady = resolveStudioCalculationState({
      hudSized: true,
      sizing: sampleSizing,
      sizingError: null,
      run: {
        summary: {
          designGrade: "A",
          solarFractionPct: 88,
          curtailmentPct: 4,
          batteryUtilizationPct: 75,
          paybackYears: 4.2,
          generatorEfficiencyKwhPerLitre: null,
        },
      } as never,
      runError: null,
      running: false,
      stale: false,
      canRun: true,
    });

    const readyStatus = resolveSheetParameterStatus({
      countyName: "Nairobi",
      dailyKwh: 45,
      sunshine: sunshineState,
      sizing: sampleSizing,
      sizingError: null,
      draft: { ...baseDraft, offPeakPriceMajor: 24.5 },
      calculation: calculationReady,
      pinnedCount: 1,
    });

    expect(readyStatus.a.status).toBe("ready");
    expect(readyStatus.b.status).toBe("ready");
    expect(readyStatus.c.status).toBe("ready");
    expect(readyStatus.d.status).toBe("ready");
    expect(readyStatus.e.status).toBe("ready");
    expect(readyStatus.f.status).toBe("ready");
    expect(readyStatus.g.status).toBe("ready");
    expect(readyStatus.allReady).toBe(true);
    expect(readyStatus.actionRequired).toBeNull();

    const missingLoadStatus = resolveSheetParameterStatus({
      countyName: "Nairobi",
      dailyKwh: 0,
      sunshine: sunshineState,
      sizing: null,
      sizingError: "No load specified",
      draft: { ...baseDraft, offPeakPriceMajor: 0 },
      calculation: resolveStudioCalculationState({
        hudSized: false,
        sizing: null,
        sizingError: null,
        run: null,
        runError: null,
        running: false,
        stale: false,
        canRun: false,
      }),
      pinnedCount: 0,
    });

    expect(missingLoadStatus.a.status).toBe("missing");
    expect(missingLoadStatus.c.status).toBe("missing");
    expect(missingLoadStatus.e.status).toBe("missing");
    expect(missingLoadStatus.d.status).toBe("check");
    expect(missingLoadStatus.allReady).toBe(false);
    expect(missingLoadStatus.actionRequired).toContain("Action needed in Site & power use");
  });
});
