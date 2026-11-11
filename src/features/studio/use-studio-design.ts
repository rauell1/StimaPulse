"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SizingCatalog } from "@/domain/sizing";
import { resolveAutomaticDraft, type PlanDraft } from "@/features/workspace/plan-draft";
import { lookupSolarResourceAction } from "@/features/workspace/run-actions";
import { COUNTIES, countySourceLabel, shouldLoadCountySunshine, siteCounty } from "./county-sunshine";
import { formatCurrencyAmount, formatMoneyMinor } from "@/lib/format";
import { ringCentroid, type LngLat } from "./geo";
import { LOAD_PRESETS, presetCurve } from "./load-presets";
import { runStudioSimulation, siteAreaCapacity, studioDraft, type StudioRun } from "./simulation";
import { publishAssistantPreview } from "@/features/assistant/live-context";
import { studioAssistantPreview } from "./assistant-context";
import type { SldContext } from "./sld";
import { STUDIO_STEPS, type StudioLoad, type StudioSite, type StudioStepId } from "./types";
import type { EvSettings } from "./components/load-profile-editor";
import { prerunChecks, readyToRun } from "./prerun-checks";
import { furthestReachableStep, missingRequirements } from "./step-requirements";
import type { StudioPrefill } from "./prefill";
import { KENYA_PLACES } from "./components/site-map";
import { INDUSTRY_TEMPLATES, type IndustryTemplate } from "./industry-templates";
import {
  extractScheduleRates,
  KENYA_AVERAGE_SOURCE,
  KPLC_SCHEDULES,
  pinStudioScenario,
  removePinnedScenario,
  STORAGE_KEY,
  type PinnedStudioScenario,
} from "./sheet-helpers";
import {
  resolveEquipmentOverrideMachine,
  resolveSheetParameterStatus,
  resolveStudioCalculationState,
  resolveStudioSunshineState,
} from "./state-machines";

export { extractScheduleRates, KENYA_AVERAGE_SOURCE, KPLC_SCHEDULES, STORAGE_KEY };
export type StudioLayout = "steps" | "sheet";

export interface LoadedStudioProject {
  id: string;
  siteId: string;
  name: string;
  siteName: string;
  draft: PlanDraft | null;
  customer?: { id: string; name: string } | null;
}

export interface UseStudioDesignOptions {
  initialDraft: PlanDraft;
  catalog: SizingCatalog;
  customer?: { id: string; name: string } | null;
  loadedProject?: LoadedStudioProject | null;
  initialTemplateId?: string | null;
  initialSite?: { id: string; name: string; customer?: { id: string; name: string } | null } | null;
  prefill?: StudioPrefill | null;
  initialLayout?: StudioLayout;
  isNewSession?: boolean;
  initialArchitecture?: "grid-tied" | "hybrid" | "off-grid" | null;
  initialMode?: string | null;
}

const commercial = LOAD_PRESETS.find(preset => preset.id === "commercial")!;

interface Saved {
  site: StudioSite;
  load: StudioLoad;
  ev: EvSettings;
  draft: PlanDraft;
  view: { center: LngLat; zoom: number };
  sunshineCounty?: string | null;
  layout?: StudioLayout;
  userSized?: boolean;
  pinnedScenarios?: PinnedStudioScenario[];
}

function readSaved(): Partial<Saved> | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<Saved>) : null;
  } catch {
    return null;
  }
}

export function useStudioDesign({
  initialDraft,
  catalog,
  customer = null,
  loadedProject = null,
  initialTemplateId = null,
  initialSite = null,
  prefill = null,
  initialLayout,
  isNewSession,
  initialArchitecture,
  initialMode,
}: UseStudioDesignOptions) {
  const isExplicitNew = Boolean(isNewSession || initialArchitecture || initialMode);

  const initialBaseDraft: PlanDraft = useMemo(() => {
    if (!isExplicitNew) return initialDraft;
    if (initialArchitecture === "grid-tied") {
      return {
        ...initialDraft,
        architecture: "grid-tied",
        gridAvailable: true,
        batteryKwh: 0,
        batteryPowerKw: 0,
        backupHours: 0,
      };
    }
    if (initialArchitecture === "hybrid") {
      return {
        ...initialDraft,
        architecture: "hybrid",
        gridAvailable: true,
        batteryKwh: 51.2,
        batteryPowerKw: 25,
        backupHours: 4,
      };
    }
    if (initialArchitecture === "off-grid" || initialMode === "water-pumping") {
      return {
        ...initialDraft,
        architecture: "off-grid",
        gridAvailable: false,
        batteryKwh: initialMode === "water-pumping" ? 20 : 60,
        batteryPowerKw: initialMode === "water-pumping" ? 10 : 30,
        backupHours: 0,
      };
    }
    return initialDraft;
  }, [initialDraft, isExplicitNew, initialArchitecture, initialMode]);

  const [step, setStep] = useState<StudioStepId>("project-setup");
  const [layout, setLayoutState] = useState<StudioLayout>(initialLayout ?? "steps");
  const [userSized, setUserSized] = useState<boolean>(
    Boolean(loadedProject) || Boolean(prefill) || Boolean(initialTemplateId) || isExplicitNew,
  );
  const effectiveSiteId = loadedProject?.siteId ?? initialSite?.id;
  const effectiveCustomer = customer ?? initialSite?.customer ?? loadedProject?.customer ?? null;
  const [site, setSite] = useState<StudioSite>({
    projectName: loadedProject?.name ?? initialSite?.name ?? "",
    siteName: loadedProject?.siteName ?? initialSite?.name ?? "",
    countySlug: loadedProject?.draft?.countySlug ?? null,
    surface: loadedProject?.draft?.siteSurface ?? (initialMode === "water-pumping" ? "ground" : "rooftop"),
    ring: loadedProject?.draft?.siteRing ?? [],
  });
  const [view, setView] = useState<{ center: LngLat; zoom: number }>({
    center: KENYA_PLACES[0].center,
    zoom: 16,
  });
  const [load, setLoadState] = useState<StudioLoad>({
    presetId: "commercial",
    kwByHour: presetCurve(commercial),
    growthPctPerYear: 3,
    designYears: 0,
  });
  const [ev, setEvState] = useState<EvSettings>({
    chargerCount: 0,
    chargerPowerKw: 7,
    daytimeFlexibleKwh: 0,
    eveningKwh: 0,
  });
  const [draft, setDraft] = useState<PlanDraft>(initialBaseDraft);
  const [run, setRun] = useState<StudioRun | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [restored, setRestored] = useState(false);
  const [storageOk, setStorageOk] = useState(false);
  const [sunshineCounty, setSunshineCounty] = useState<string | null>(null);
  const [sunshineStatus, setSunshineStatus] = useState<{ state: "loading" | "failed"; county: string } | null>(null);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [templateToast, setTemplateToast] = useState<string | null>(null);
  const [selectedTariffId, setSelectedTariffId] = useState<string>("");
  const selectedSchedule = KPLC_SCHEDULES.find(item => item.slug === selectedTariffId) ?? null;
  const [includeTariffAllIn, setIncludeTariffAllIn] = useState<boolean>(true);
  const [pinnedScenarios, setPinnedScenarios] = useState<PinnedStudioScenario[]>([]);

  const setLayout = useCallback((nextLayout: StudioLayout) => {
    setLayoutState(nextLayout);
    try {
      const url = new URL(window.location.href);
      if (nextLayout === "sheet") {
        url.searchParams.set("layout", "sheet");
      } else {
        url.searchParams.delete("layout");
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    } catch {
      /* URL update unavailable outside browser */
    }
  }, []);

  const setLoad = useCallback((next: StudioLoad | ((current: StudioLoad) => StudioLoad)) => {
    setUserSized(true);
    setLoadState(next);
  }, []);

  const setEv = useCallback((next: EvSettings | ((current: EvSettings) => EvSettings)) => {
    setUserSized(true);
    setEvState(next);
  }, []);

  const handleApplyTemplate = useCallback((tpl: IndustryTemplate) => {
    setActiveTemplateId(tpl.id);
    setUserSized(true);
    setSite(current => ({
      ...current,
      projectName:
        current.projectName && current.projectName !== "Design studio option"
          ? current.projectName
          : `${tpl.name} Solar`,
      surface: tpl.surface,
    }));
    setLoadState({
      presetId: "custom",
      kwByHour: [...tpl.kwByHour],
      growthPctPerYear: 3,
      designYears: 0,
    });
    if (tpl.ev) {
      setEvState({ ...tpl.ev });
    } else {
      setEvState({ chargerCount: 0, chargerPowerKw: 7, daytimeFlexibleKwh: 0, eveningKwh: 0 });
    }
    setDraft(current => ({
      ...current,
      dailyLoadKwh: tpl.dailyKwh,
      peakLoadKw: tpl.peakKw,
      essentialLoadKw: tpl.essentialKw,
      backupHours: tpl.backupHours,
      architecture: tpl.architecture,
      gridAvailable: tpl.gridAvailable,
      measuredLoadKwByHour: [...tpl.kwByHour],
      measuredLoadSource: `template:${tpl.id}`,
    }));
    setTemplateToast(`Applied template: ${tpl.name}`);
    window.setTimeout(() => setTemplateToast(null), 4000);
  }, []);

  // Restore this browser's last Studio session once, or load existing project data.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from the saved project or browser storage */
    if (loadedProject) {
      const savedRing = loadedProject.draft?.siteRing ?? [];
      const savedSurface = loadedProject.draft?.siteSurface ?? "rooftop";
      const savedCountySlug = loadedProject.draft?.countySlug ?? null;
      setSite(current => ({
        ...current,
        projectName: loadedProject.name,
        siteName: loadedProject.siteName,
        countySlug: savedCountySlug ?? current.countySlug,
        surface: savedSurface,
        ring: savedRing.length >= 3 ? savedRing : current.ring,
      }));
      if (savedRing.length >= 3) {
        const center = ringCentroid(savedRing);
        if (center) setView({ center, zoom: 17 });
      } else if (savedCountySlug) {
        const chosen = COUNTIES.find(item => item.slug === savedCountySlug);
        if (chosen) setView({ center: [chosen.lng, chosen.lat], zoom: 15 });
      }
      if (loadedProject.draft) {
        setDraft(loadedProject.draft);
        if (loadedProject.draft.measuredLoadKwByHour?.length === 24) {
          setLoadState({
            presetId: "custom",
            kwByHour: [...loadedProject.draft.measuredLoadKwByHour],
            growthPctPerYear: 3,
            designYears: 0,
          });
        }
        if (loadedProject.draft.evChargerCount > 0) {
          setEvState({
            chargerCount: loadedProject.draft.evChargerCount,
            chargerPowerKw: loadedProject.draft.evChargerPowerKw,
            daytimeFlexibleKwh: loadedProject.draft.evDaytimeFlexibleKwh,
            eveningKwh: loadedProject.draft.evEveningKwh,
          });
        }
      }
      setUserSized(true);
      setRestored(true);
      return;
    }

    if (initialTemplateId && !loadedProject) {
      const match = INDUSTRY_TEMPLATES.find(t => t.id === initialTemplateId);
      if (match) {
        handleApplyTemplate(match);
        if (initialSite) {
          setSite(current => ({ ...current, projectName: initialSite.name, siteName: initialSite.name }));
        }
        setRestored(true);
        setStorageOk(true);
        return;
      }
    }

    if (prefill && !loadedProject) {
      if (prefill.dailyKwh) {
        setLoadState(current => ({
          ...current,
          presetId: "commercial",
          kwByHour: presetCurve(commercial, prefill.dailyKwh),
        }));
      }
      setDraft({
        ...initialDraft,
        ...(prefill.backupHours !== undefined ? { backupHours: prefill.backupHours } : {}),
        ...(prefill.essentialKw !== undefined ? { essentialLoadKw: prefill.essentialKw } : {}),
        ...(prefill.tariffMajor
          ? {
              offPeakPriceMajor: prefill.tariffMajor,
              peakPriceMajor: Math.max(initialDraft.peakPriceMajor, prefill.tariffMajor),
            }
          : {}),
      });
      if (initialSite) {
        setSite(current => ({ ...current, projectName: initialSite.name, siteName: initialSite.name }));
      }
      setUserSized(true);
      try {
        window.localStorage.setItem(`${STORAGE_KEY}.probe`, "1");
        window.localStorage.removeItem(`${STORAGE_KEY}.probe`);
        setStorageOk(true);
      } catch {
        setStorageOk(false);
      }
      setRestored(true);
      return;
    }

    if (initialSite && !loadedProject) {
      setSite(current => ({
        ...current,
        projectName: initialSite.name,
        siteName: initialSite.name,
      }));
      try {
        window.localStorage.setItem(`${STORAGE_KEY}.probe`, "1");
        window.localStorage.removeItem(`${STORAGE_KEY}.probe`);
        setStorageOk(true);
      } catch {
        setStorageOk(false);
      }
      setRestored(true);
      return;
    }

    if (isExplicitNew && !loadedProject) {
      if (initialMode === "water-pumping") {
        const match = INDUSTRY_TEMPLATES.find(t => t.id === "water-pumping-15kw");
        if (match) handleApplyTemplate(match);
      }
      try {
        window.localStorage.removeItem(STORAGE_KEY);
        setStorageOk(true);
      } catch {
        setStorageOk(false);
      }
      setRestored(true);
      return;
    }

    const saved = readSaved();
    if (saved?.site) setSite(saved.site);
    if (saved?.load?.kwByHour?.length === 24) setLoadState(saved.load);
    if (saved?.ev) setEvState(saved.ev);
    if (saved?.draft) setDraft({ ...initialDraft, ...saved.draft });
    if (saved?.view) setView(saved.view);
    if (saved?.sunshineCounty) setSunshineCounty(saved.sunshineCounty);
    if (saved?.userSized) setUserSized(true);
    if (Array.isArray(saved?.pinnedScenarios)) setPinnedScenarios(saved.pinnedScenarios);
    if (!initialLayout && (saved?.layout === "sheet" || saved?.layout === "steps")) {
      setLayoutState(saved.layout);
    }
    try {
      window.localStorage.setItem(`${STORAGE_KEY}.probe`, "1");
      window.localStorage.removeItem(`${STORAGE_KEY}.probe`);
      setStorageOk(true);
    } catch {
      setStorageOk(false);
    }
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [initialDraft, loadedProject, initialTemplateId, initialSite, prefill, initialLayout, handleApplyTemplate, isExplicitNew, initialMode]);

  useEffect(() => {
    if (!restored) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          site,
          load,
          ev,
          draft,
          view,
          sunshineCounty,
          layout,
          userSized,
          pinnedScenarios,
        } satisfies Saved),
      );
    } catch {
      /* storage unavailable: the design simply is not kept on this device */
    }
  }, [restored, site, load, ev, draft, view, sunshineCounty, layout, userSized, pinnedScenarios]);

  // County-smart sunshine: once the county is known, load its satellite
  // record without a click, unless the user chose site data or typed values.
  const county = siteCounty(site);
  const countyToLoad = restored && shouldLoadCountySunshine(draft, sunshineCounty, county) ? county : null;
  useEffect(() => {
    if (!countyToLoad) return;
    let cancelled = false;
    const form = new FormData();
    form.set("latitude", countyToLoad.lat.toFixed(4));
    form.set("longitude", countyToLoad.lng.toFixed(4));
    form.set("provider", "nasa");
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- shows progress for the request this effect starts */
    setSunshineStatus({ state: "loading", county: countyToLoad.name });
    lookupSolarResourceAction({}, form).then(
      result => {
        if (cancelled) return;
        if (result.error || !result.monthlyPeakSunHours || !result.source) {
          setSunshineStatus({ state: "failed", county: countyToLoad.name });
          setSunshineCounty(countyToLoad.slug);
          return;
        }
        setDraft(current => ({
          ...current,
          monthlyPeakSunHours: result.monthlyPeakSunHours!,
          monthlyAmbientTempC: result.monthlyAmbientTempC ?? current.monthlyAmbientTempC,
          solarSource: countySourceLabel(result.source!, countyToLoad),
          solarDatasetVersion: result.datasetVersion ?? null,
          solarIrradianceBasis: "horizontal",
          solarStudy: null,
        }));
        setSunshineCounty(countyToLoad.slug);
        setSunshineStatus(null);
      },
      () => {
        if (!cancelled) {
          setSunshineStatus({ state: "failed", county: countyToLoad.name });
          setSunshineCounty(countyToLoad.slug);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [countyToLoad]);

  const patchDraft = useCallback((patch: Partial<PlanDraft>) => {
    setUserSized(true);
    setDraft(current => ({ ...current, ...patch }));
  }, []);

  /** Sunshine edits from the card: a site lookup or typed values replace the county record; a reset returns to it. */
  const patchSunshine = useCallback(
    (patch: Partial<PlanDraft>) => {
      setSunshineCounty(null);
      setSunshineStatus(null);
      patchDraft(patch);
    },
    [patchDraft],
  );

  const evDraft = useMemo(
    () => ({
      ...draft,
      evChargerCount: ev.chargerCount,
      evChargerPowerKw: ev.chargerPowerKw,
      evDaytimeFlexibleKwh: ev.daytimeFlexibleKwh,
      evEveningKwh: ev.eveningKwh,
    }),
    [draft, ev],
  );

  const panelWatts = catalog.panels.find(panel => panel.id === draft.selectedPanelId)?.watts ?? draft.panelWatts;
  const capacity = useMemo(() => siteAreaCapacity(site, panelWatts), [site, panelWatts]);
  const centroid = ringCentroid(site.ring);

  // Live sizing for the design step, the sheet, and the HUD, before the full simulation.
  const live = useMemo(() => {
    try {
      const folded = studioDraft(evDraft, site, load, catalog);
      return { draft: folded, sizing: resolveAutomaticDraft(folded, catalog).sizing, error: null };
    } catch (error) {
      return {
        draft: null,
        sizing: null,
        error: error instanceof Error ? error.message : "These inputs cannot be sized.",
      };
    }
  }, [evDraft, site, load, catalog]);

  // Loan terms are read straight from the draft by the loan check; changing
  // them does not need the year to be simulated again.
  const runKey = JSON.stringify([
    { ...evDraft, debtFractionPct: 0, loanInterestRatePct: 0, loanTermYears: 0 },
    site,
    load,
  ]);
  const [runFor, setRunFor] = useState<string | null>(null);
  const stale = run !== null && runFor !== runKey;

  const simulate = useCallback(() => {
    setRunning(true);
    setRunError(null);
    // Yield a frame so the busy state paints before the 8,760-hour loop.
    window.setTimeout(() => {
      try {
        if (!live.draft) throw new Error(live.error ?? "These inputs cannot be sized.");
        setRun(runStudioSimulation(live.draft, catalog, capacity));
        setRunFor(runKey);
      } catch (error) {
        setRunError(error instanceof Error ? error.message : "The simulation could not run.");
      } finally {
        setRunning(false);
      }
    }, 16);
  }, [live.draft, live.error, catalog, capacity, runKey]);

  const dailyKwh = live.draft?.dailyLoadKwh ?? load.kwByHour.reduce((a, b) => a + b, 0);
  const peakKw = live.draft?.peakLoadKw ?? Math.max(...load.kwByHour);

  const checks = prerunChecks({
    county,
    capacity,
    dailyKwh,
    peakKw,
    evChargers: ev.chargerCount,
    draft,
    sizing: live.sizing,
    sizingError: live.error,
  });
  const canRun = readyToRun(checks) && Boolean(live.draft);

  const index = STUDIO_STEPS.findIndex(item => item.id === step);
  // The HUD and Sheet size the system immediately in Sheet mode, or once power use has been looked at in Steps mode.
  const hudSized =
    (layout === "sheet" || index > 0 || userSized || Boolean(loadedProject) || Boolean(prefill) || Boolean(initialTemplateId)) &&
    dailyKwh > 0;

  const pinCurrentScenario = useCallback(
    (customLabel?: string) => {
      if (!live.sizing) return;
      const f = run?.preview.financial ?? null;
      const defaultName =
        customLabel?.trim() ||
        site.projectName.trim() ||
        `${live.sizing.pv.actualKwp.toFixed(1)} kWp + ${live.sizing.battery.nameplateKwh.toFixed(0)} kWh`;
      setPinnedScenarios(current =>
        pinStudioScenario(current, {
          label: defaultName,
          dailyKwh,
          peakKw,
          pvKwp: live.sizing!.pv.actualKwp,
          panelCount: live.sizing!.pv.panelCount,
          batteryKwh: live.sizing!.battery.nameplateKwh,
          inverterKw: live.sizing!.inverter.acKw,
          totalCostMajor: live.sizing!.cost.total,
          savingsYear1Minor: f ? f.savingsYear1Minor : null,
          paybackYears: f ? f.simplePaybackYears : null,
          npvMinor: f ? f.npvMinor : null,
          grade: run?.assessment.grade ?? null,
          draft: { ...draft },
          load: { ...load, kwByHour: [...load.kwByHour] },
        }),
      );
    },
    [live.sizing, run, site.projectName, dailyKwh, peakKw, draft, load],
  );

  const removeScenario = useCallback((id: string) => {
    setPinnedScenarios(current => removePinnedScenario(current, id));
  }, []);

  const restoreScenario = useCallback((scenario: PinnedStudioScenario) => {
    setUserSized(true);
    setDraft({ ...scenario.draft });
    setLoadState({ ...scenario.load, kwByHour: [...scenario.load.kwByHour] });
  }, []);

  // Debounce full-year simulation (~280 ms) across both Steps and Sheet views so results stay live and synchronized.
  useEffect(() => {
    const draftToRun = live.draft;
    if (!restored || !hudSized || !draftToRun) return;
    if (runFor === runKey && !runError) return;
    let frameTimer: number | null = null;
    const debounceTimer = window.setTimeout(() => {
      setRunning(true);
      setRunError(null);
      frameTimer = window.setTimeout(() => {
        try {
          setRun(runStudioSimulation(draftToRun, catalog, capacity));
          setRunFor(runKey);
        } catch (error) {
          setRunError(error instanceof Error ? error.message : "The simulation could not run.");
        } finally {
          setRunning(false);
        }
      }, 16);
    }, 280);
    return () => {
      window.clearTimeout(debounceTimer);
      if (frameTimer !== null) window.clearTimeout(frameTimer);
    };
  }, [restored, hudSized, live.draft, catalog, capacity, runKey, runFor, runError]);

  // Share the latest calculated design with the assistant drawer, so it can
  // answer about what is on screen. A result for older inputs is withheld
  // rather than explained as if it were current.
  useEffect(() => {
    publishAssistantPreview(run && !stale ? studioAssistantPreview(run) : null);
  }, [run, stale]);
  useEffect(() => () => publishAssistantPreview(null), []);

  const calculationMachine = resolveStudioCalculationState({
    hudSized,
    sizing: live.sizing,
    sizingError: live.error,
    run,
    runError,
    running,
    stale,
    canRun,
  });
  const sunshineMachine = resolveStudioSunshineState(draft, sunshineStatus);
  const overrideMachine = resolveEquipmentOverrideMachine(draft);
  const parameterStatus = resolveSheetParameterStatus({
    countyName: county?.name ?? null,
    dailyKwh,
    sunshine: sunshineMachine,
    sizing: live.sizing,
    sizingError: live.error,
    draft,
    calculation: calculationMachine,
    pinnedCount: pinnedScenarios.length,
  });

  const requirementInput = {
    projectName: site.projectName,
    hasCounty: county !== null,
    dailyKwh,
    sunshineConfirmed: sunshineMachine.isConfirmed,
    sunshineLoading: sunshineMachine.isLoading,
    systemBuildable: Boolean(live.sizing) && checks.find(item => item.id === "system")?.state !== "missing",
    gridAvailable: draft.gridAvailable,
    electricityPrice: draft.offPeakPriceMajor,
    hasGenerator: draft.hasGenerator,
    dieselPrice: draft.fuelPricePerLMajor,
    exportAllowed: draft.exportAllowed,
    exportPrice: draft.exportPricePerKwhMajor,
    resultsCurrent: calculationMachine.isUpToDate,
  };

  const currency = run?.preview.financial.currency ?? "KES";
  const money = useCallback(
    (minor: number) =>
      Math.abs(minor) >= 100_000
        ? formatCurrencyAmount(Math.round(minor / 100), currency, draft.countryCode, 0)
        : formatMoneyMinor(minor, currency, 2, draft.countryCode),
    [currency, draft.countryCode],
  );

  const missing = missingRequirements(step, requirementInput);
  const reachable = furthestReachableStep(requirementInput);
  const sldContext = useMemo<SldContext | null>(
    () =>
      run
        ? {
            projectName: site.projectName,
            siteName: site.siteName || (county ? `${county.name} County` : ""),
            gridAvailable: run.inputs.grid.available,
            hasGenerator: Boolean(run.inputs.generator),
            peakLoadKw: Math.max(...run.inputs.loadKwByHour),
            essentialLoadKw: live.draft?.essentialLoadKw ?? draft.essentialLoadKw,
            issuedOn: new Date().toISOString().slice(0, 10),
            runsM: {
              pvString: draft.pvStringRunM,
              dcMain: draft.dcMainRunM,
              acOutput: draft.acRunM,
              battery: draft.batteryRunM,
            },
          }
        : null,
    [run, site.projectName, site.siteName, county, live.draft, draft],
  );

  return {
    step,
    setStep,
    layout,
    setLayout,
    userSized,
    setUserSized,
    effectiveSiteId,
    effectiveCustomer,
    site,
    setSite,
    view,
    setView,
    load,
    setLoad,
    ev,
    setEv,
    draft,
    setDraft,
    patchDraft,
    patchSunshine,
    run,
    runError,
    running,
    stale,
    simulate,
    storageOk,
    sunshineStatus,
    activeTemplateId,
    templateToast,
    selectedTariffId,
    setSelectedTariffId,
    selectedSchedule,
    includeTariffAllIn,
    setIncludeTariffAllIn,
    handleApplyTemplate,
    county,
    panelWatts,
    capacity,
    centroid,
    live,
    dailyKwh,
    peakKw,
    checks,
    canRun,
    currency,
    money,
    index,
    hudSized,
    missing,
    reachable,
    sldContext,
    pinnedScenarios,
    pinCurrentScenario,
    removeScenario,
    restoreScenario,
    calculationMachine,
    sunshineMachine,
    overrideMachine,
    parameterStatus,
  };
}

export type StudioDesignState = ReturnType<typeof useStudioDesign>;
