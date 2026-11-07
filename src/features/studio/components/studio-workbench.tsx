"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LogoMark } from "@/features/brand/logo";
import { JourneyMini } from "@/features/workspace/components/journey-mini";
import { MONTH_NAMES } from "@/domain/solar-resource";
import type { SizingCatalog } from "@/domain/sizing";
import { resolveAutomaticDraft, type PlanDraft } from "@/features/workspace/plan-draft";
import { lookupSolarResourceAction } from "@/features/workspace/run-actions";
import { COUNTIES, countySourceLabel, shouldLoadCountySunshine, siteCounty } from "../county-sunshine";
import { investmentVerdict, assessmentSummary, sensitivitySummary } from "@/domain/plain-language";
import { formatCurrencyAmount, formatMoneyMinor } from "@/lib/format";
import { polygonAreaM2, ringCentroid, type LngLat } from "../geo";
import { LOAD_PRESETS, presetCurve } from "../load-presets";
import { runStudioSimulation, siteAreaCapacity, studioDraft, type StudioRun } from "../simulation";
import type { SldContext } from "../sld";
import { STUDIO_STEPS, type StudioLoad, type StudioSite, type StudioStepId } from "../types";
import { LoadProfileEditor, type EvSettings } from "./load-profile-editor";
import { DesignAssessmentCard } from "./design-assessment";
import { SensitivityTornado } from "./sensitivity-tornado";
import { prerunChecks, readyToRun } from "../prerun-checks";
import { furthestReachableStep, missingRequirements } from "../step-requirements";
import type { StudioPrefill } from "../prefill";
import { PrerunChecklist, ScoreGauge } from "./results-visuals";
import { ContinueToAssessmentButton, SaveProjectButton } from "./save-project-button";
import { SingleLineDiagram } from "./single-line-diagram";
import { SiteMap, KENYA_PLACES } from "./site-map";
import { Kpi } from "./kpi";
import { SolarResourceCard } from "./solar-resource-card";
import { QuickQuotePanel } from "./quick-quote-panel";
import { LoanCheck, TariffBreakdown } from "./finance-checks";
import { IndustryTemplatesBar } from "./industry-templates";
import { INDUSTRY_TEMPLATES, type IndustryTemplate } from "../industry-templates";
import type { TenderScenario } from "./tender-panel";
import {
  APPROVED_REGIONAL_TARIFFS,
  EPRA_KPLC_EMOBILITY_TOU,
  computeAllInRate,
  KPLC_STANDARD_SURCHARGES,
  type ReviewedTariffProfile,
} from "@/domain/tariffs";
import { latestFuelPrices } from "@/domain/fuel-prices";

const KPLC_SCHEDULES: readonly ReviewedTariffProfile[] = [...APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_EMOBILITY_TOU];

function extractScheduleRates(profile: ReviewedTariffProfile, allIn: boolean) {
  const windows = profile.structure.energyWindows;
  const minMinor = Math.min(...windows.map(w => w.pricePerKwhMinor));
  const maxMinor = Math.max(...windows.map(w => w.pricePerKwhMinor));
  const peakWin = windows.find(w => w.pricePerKwhMinor === maxMinor && maxMinor > minMinor);
  const surcharges = profile.structure.surcharges ?? KPLC_STANDARD_SURCHARGES;
  const offPeakMinor = allIn ? computeAllInRate(minMinor, surcharges) : minMinor;
  const peakMinor = allIn ? computeAllInRate(maxMinor, surcharges) : maxMinor;
  return {
    offPeakPriceMajor: offPeakMinor / 100,
    peakPriceMajor: peakMinor / 100,
    peakStartHour: peakWin ? peakWin.startHour : 18,
    peakEndHour: peakWin ? peakWin.endHour : 22,
    demandChargePerKwMajor:
      profile.structure.demandChargeMinorPerKwMonth > 0
        ? profile.structure.demandChargeMinorPerKwMonth / 100
        : null,
  };
}

export interface LoadedStudioProject {
  id: string;
  siteId: string;
  name: string;
  siteName: string;
  draft: PlanDraft | null;
  customer?: { id: string; name: string } | null;
}

interface Props {
  initialDraft: PlanDraft;
  catalog: SizingCatalog;
  scenarios: TenderScenario[];
  canTender: boolean;
  /** Shown at the top of the studio rail; the issuing organization of anything saved. */
  organizationName?: string;
  /** The customer the design is for, when started from their customer page. */
  customer?: { id: string; name: string } | null;
  /** When opened from an existing project option, pre-loads its data into the visual designer. */
  loadedProject?: LoadedStudioProject | null;
  /** When opened with an industry preset template ID (e.g. 'hospital-50kw'). */
  initialTemplateId?: string | null;
  /** When opened directly from a created project site. */
  initialSite?: { id: string; name: string; customer?: { id: string; name: string } | null } | null;
  /** Numbers carried in from a quick estimate; they start a fresh design. */
  prefill?: StudioPrefill | null;
}

const STORAGE_KEY = "stimapulse.studio.v1";
/** The sunshine source named when the planner chooses the national average on purpose. */
const KENYA_AVERAGE_SOURCE = "Kenya national average (StimaPulse market climatology), confirmed by the planner";
const commercial = LOAD_PRESETS.find(preset => preset.id === "commercial")!;

interface Saved { site: StudioSite; load: StudioLoad; ev: EvSettings; draft: PlanDraft; view: { center: LngLat; zoom: number }; sunshineCounty?: string | null }

function readSaved(): Partial<Saved> | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as Partial<Saved> : null;
  } catch {
    return null;
  }
}

/** Seven-stage design workbench: site, demand, sunshine, design, finance, 8,760 h simulation, SLD and tender. */
export function StudioWorkbench({
  initialDraft,
  catalog,
  scenarios,
  canTender,
  organizationName,
  customer = null,
  loadedProject = null,
  initialTemplateId = null,
  initialSite = null,
  prefill = null,
}: Props) {
  const [step, setStep] = useState<StudioStepId>("project-setup");
  const effectiveSiteId = loadedProject?.siteId ?? initialSite?.id;
  const effectiveCustomer = customer ?? initialSite?.customer ?? loadedProject?.customer ?? null;
  const [site, setSite] = useState<StudioSite>({
    projectName: loadedProject?.name ?? initialSite?.name ?? "",
    siteName: loadedProject?.siteName ?? initialSite?.name ?? "",
    countySlug: loadedProject?.draft?.countySlug ?? null,
    surface: loadedProject?.draft?.siteSurface ?? "rooftop",
    ring: loadedProject?.draft?.siteRing ?? [],
  });
  const [view, setView] = useState<{ center: LngLat; zoom: number }>({ center: KENYA_PLACES[0].center, zoom: 16 });
  const [load, setLoad] = useState<StudioLoad>({ presetId: "commercial", kwByHour: presetCurve(commercial), growthPctPerYear: 3, designYears: 0 });
  const [ev, setEv] = useState<EvSettings>({ chargerCount: 0, chargerPowerKw: 7, daytimeFlexibleKwh: 0, eveningKwh: 0 });
  const [draft, setDraft] = useState<PlanDraft>(initialDraft);
  const [run, setRun] = useState<StudioRun | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [restored, setRestored] = useState(false);
  // Whether this browser can keep the design; every change is then saved at once.
  const [storageOk, setStorageOk] = useState(false);
  // County whose record the current sunshine values were loaded from automatically.
  const [sunshineCounty, setSunshineCounty] = useState<string | null>(null);
  const [sunshineStatus, setSunshineStatus] = useState<{ state: "loading" | "failed"; county: string } | null>(null);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [templateToast, setTemplateToast] = useState<string | null>(null);
  const [selectedTariffId, setSelectedTariffId] = useState<string>("");
  const selectedSchedule = KPLC_SCHEDULES.find(item => item.slug === selectedTariffId) ?? null;
  const [includeTariffAllIn, setIncludeTariffAllIn] = useState<boolean>(true);

  const handleApplyTemplate = (tpl: IndustryTemplate) => {
    setActiveTemplateId(tpl.id);
    setSite(current => ({
      ...current,
      projectName: current.projectName && current.projectName !== "Design studio option" ? current.projectName : `${tpl.name} Solar`,
      surface: tpl.surface,
    }));
    setLoad({
      presetId: "custom",
      kwByHour: [...tpl.kwByHour],
      growthPctPerYear: 3,
      designYears: 0,
    });
    if (tpl.ev) {
      setEv({ ...tpl.ev });
    } else {
      setEv({ chargerCount: 0, chargerPowerKw: 7, daytimeFlexibleKwh: 0, eveningKwh: 0 });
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
  };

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
          setLoad({
            presetId: "custom",
            kwByHour: [...loadedProject.draft.measuredLoadKwByHour],
            growthPctPerYear: 3,
            designYears: 0,
          });
        }
        if (loadedProject.draft.evChargerCount > 0) {
          setEv({
            chargerCount: loadedProject.draft.evChargerCount,
            chargerPowerKw: loadedProject.draft.evChargerPowerKw,
            daytimeFlexibleKwh: loadedProject.draft.evDaytimeFlexibleKwh,
            eveningKwh: loadedProject.draft.evEveningKwh,
          });
        }
      }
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
      if (prefill.dailyKwh) setLoad(current => ({ ...current, presetId: "commercial", kwByHour: presetCurve(commercial, prefill.dailyKwh) }));
      setDraft({
        ...initialDraft,
        ...(prefill.backupHours !== undefined ? { backupHours: prefill.backupHours } : {}),
        ...(prefill.essentialKw !== undefined ? { essentialLoadKw: prefill.essentialKw } : {}),
        ...(prefill.tariffMajor ? { offPeakPriceMajor: prefill.tariffMajor, peakPriceMajor: Math.max(initialDraft.peakPriceMajor, prefill.tariffMajor) } : {}),
      });
      if (initialSite) setSite(current => ({ ...current, projectName: initialSite.name, siteName: initialSite.name }));
      try { window.localStorage.setItem(`${STORAGE_KEY}.probe`, "1"); window.localStorage.removeItem(`${STORAGE_KEY}.probe`); setStorageOk(true); } catch { setStorageOk(false); }
      setRestored(true);
      return;
    }

    if (initialSite && !loadedProject) {
      setSite(current => ({
        ...current,
        projectName: initialSite.name,
        siteName: initialSite.name,
      }));
      try { window.localStorage.setItem(`${STORAGE_KEY}.probe`, "1"); window.localStorage.removeItem(`${STORAGE_KEY}.probe`); setStorageOk(true); } catch { setStorageOk(false); }
      setRestored(true);
      return;
    }

    const saved = readSaved();
    if (saved?.site) setSite(saved.site);
    if (saved?.load?.kwByHour?.length === 24) setLoad(saved.load);
    if (saved?.ev) setEv(saved.ev);
    if (saved?.draft) setDraft({ ...initialDraft, ...saved.draft });
    if (saved?.view) setView(saved.view);
    if (saved?.sunshineCounty) setSunshineCounty(saved.sunshineCounty);
    try { window.localStorage.setItem(`${STORAGE_KEY}.probe`, "1"); window.localStorage.removeItem(`${STORAGE_KEY}.probe`); setStorageOk(true); } catch { setStorageOk(false); }
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [initialDraft, loadedProject, initialTemplateId, initialSite, prefill]);
  useEffect(() => {
    if (!restored) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ site, load, ev, draft, view, sunshineCounty } satisfies Saved));
    } catch { /* storage unavailable: the design simply is not kept on this device */ }
  }, [restored, site, load, ev, draft, view, sunshineCounty]);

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
    lookupSolarResourceAction({}, form).then(result => {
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
    }, () => { if (!cancelled) { setSunshineStatus({ state: "failed", county: countyToLoad.name }); setSunshineCounty(countyToLoad.slug); } });
    return () => { cancelled = true; };
  }, [countyToLoad]);

  const patchDraft = (patch: Partial<PlanDraft>) => setDraft(current => ({ ...current, ...patch }));
  /** Sunshine edits from the card: a site lookup or typed values replace the county record; a reset returns to it. */
  const patchSunshine = (patch: Partial<PlanDraft>) => { setSunshineCounty(null); setSunshineStatus(null); patchDraft(patch); };
  const evDraft = useMemo(() => ({ ...draft, evChargerCount: ev.chargerCount, evChargerPowerKw: ev.chargerPowerKw, evDaytimeFlexibleKwh: ev.daytimeFlexibleKwh, evEveningKwh: ev.eveningKwh }), [draft, ev]);

  const panelWatts = catalog.panels.find(panel => panel.id === draft.selectedPanelId)?.watts ?? draft.panelWatts;
  const capacity = useMemo(() => siteAreaCapacity(site, panelWatts), [site, panelWatts]);
  const centroid = ringCentroid(site.ring);

  // Live sizing for the design step and the HUD, before the full simulation.
  const live = useMemo(() => {
    try {
      const folded = studioDraft(evDraft, site, load, catalog);
      return { draft: folded, sizing: resolveAutomaticDraft(folded, catalog).sizing, error: null };
    } catch (error) {
      return { draft: null, sizing: null, error: error instanceof Error ? error.message : "These inputs cannot be sized." };
    }
  }, [evDraft, site, load, catalog]);

  // Loan terms are read straight from the draft by the loan check; changing
  // them does not need the year to be simulated again.
  const runKey = JSON.stringify([{ ...evDraft, debtFractionPct: 0, loanInterestRatePct: 0, loanTermYears: 0 }, site, load]);
  const [runFor, setRunFor] = useState<string | null>(null);
  const stale = run !== null && runFor !== runKey;

  const simulate = () => {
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
  };

  const checks = prerunChecks({
    county,
    capacity,
    dailyKwh: live.draft?.dailyLoadKwh ?? load.kwByHour.reduce((a, b) => a + b, 0),
    peakKw: live.draft?.peakLoadKw ?? Math.max(...load.kwByHour),
    evChargers: ev.chargerCount,
    draft,
    sizing: live.sizing,
    sizingError: live.error,
  });
  const canRun = readyToRun(checks) && Boolean(live.draft);

  // Each step's essentials must be filled in before moving on; later steps
  // stay locked until then, so a finished design accounts for everything.
  const requirementInput = {
    projectName: site.projectName,
    hasCounty: county !== null,
    dailyKwh: live.draft?.dailyLoadKwh ?? load.kwByHour.reduce((a, b) => a + b, 0),
    sunshineConfirmed: Boolean(draft.solarSource),
    sunshineLoading: sunshineStatus?.state === "loading",
    systemBuildable: Boolean(live.sizing) && checks.find(item => item.id === "system")?.state !== "missing",
    gridAvailable: draft.gridAvailable,
    electricityPrice: draft.offPeakPriceMajor,
    hasGenerator: draft.hasGenerator,
    dieselPrice: draft.fuelPricePerLMajor,
    exportAllowed: draft.exportAllowed,
    exportPrice: draft.exportPricePerKwhMajor,
    resultsCurrent: run !== null && !stale,
  };

  const currency = run?.preview.financial.currency ?? "KES";
  // Whole shillings read more easily; cents only matter for prices per kWh.
  const money = (minor: number) => Math.abs(minor) >= 100_000 ? formatCurrencyAmount(Math.round(minor / 100), currency, draft.countryCode, 0) : formatMoneyMinor(minor, currency, 2, draft.countryCode);
  const index = STUDIO_STEPS.findIndex(item => item.id === step);
  // The HUD sizes the system once power use has been looked at, or came with the design.
  const hudSized = index > 0 || Boolean(loadedProject) || Boolean(prefill) || Boolean(initialTemplateId);
  const missing = missingRequirements(step, requirementInput);
  const reachable = furthestReachableStep(requirementInput);
  const sldContext = useMemo<SldContext | null>(() => run ? {
    projectName: site.projectName,
    siteName: site.siteName || (county ? `${county.name} County` : ""),
    gridAvailable: run.inputs.grid.available,
    hasGenerator: Boolean(run.inputs.generator),
    peakLoadKw: Math.max(...run.inputs.loadKwByHour),
    essentialLoadKw: live.draft?.essentialLoadKw ?? draft.essentialLoadKw,
    issuedOn: new Date().toISOString().slice(0, 10),
    runsM: { pvString: draft.pvStringRunM, dcMain: draft.dcMainRunM, acOutput: draft.acRunM, battery: draft.batteryRunM },
  } : null, [run, site.projectName, site.siteName, county, live.draft, draft]);

  return (
    <div className="studio">
      <nav className="studio-steps" aria-label="Studio stages">
        <div className="studio-rail-head">
          <Link className="studio-rail-brand" href="/workspace" aria-label="StimaPulse workspace overview">
            <span className="studio-rail-logo"><LogoMark size={22} stroke="#275D4A" /></span>
            <span><strong>StimaPulse</strong><small>Project step 1: Design</small></span>
          </Link>
          {organizationName && <span className="studio-rail-org" title="Active organization">{organizationName}{customer ? <small>For {customer.name}</small> : null}</span>}
        </div>
        <ol>
          {STUDIO_STEPS.map((item, position) => (
            <li key={item.id}>
              <button type="button" aria-current={item.id === step ? "step" : undefined} onClick={() => setStep(item.id)} data-done={position < index || undefined} disabled={position > reachable} title={position > reachable ? "Finish the earlier steps first" : undefined}>
                <span className="studio-step-number" aria-hidden="true">{position < index ? "✓" : position + 1}</span>
                <span><strong>{item.label}</strong><small>{item.hint}</small></span>
              </button>
            </li>
          ))}
        </ol>
        <div className="studio-rail-foot">
          {loadedProject ? (
            <Link href={`/workspace/projects/${loadedProject.id}`}>
              <strong>Project overview</strong>
              <small>Back to {loadedProject.name}</small>
            </Link>
          ) : (
            <Link href="/workspace/projects"><strong>Projects</strong><small>Save, reopen, compare</small></Link>
          )}
          <button type="button" className="studio-rail-reset" onClick={() => window.dispatchEvent(new Event("safari-ai-ask"))}><strong>Ask StimaPulse AI</strong><small>Questions about this design</small></button>
          <Link href="/workspace"><strong>Exit studio</strong><small>Back to your workspace</small></Link>
          <button type="button" className="studio-rail-reset" onClick={() => {
            if (!window.confirm("Start a new design? The design saved on this device is cleared.")) return;
            try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* storage blocked: nothing saved */ }
            window.location.reload();
          }}><strong>Start over</strong><small>Clear this design</small></button>
        </div>
      </nav>

      <section className="studio-stage" aria-labelledby="studio-stage-title">
        <p className="studio-crumb"><span>StimaPulse</span><span>{loadedProject ? loadedProject.name : "New project"}</span><span>Design</span><strong>{STUDIO_STEPS[index].label}</strong></p>
        <header className="studio-stage-header">
          <div>
            <p className="studio-eyebrow">Step {index + 1} of {STUDIO_STEPS.length}</p>
            <h2 id="studio-stage-title">{STUDIO_STEPS[index].label}</h2>
            <p className="studio-intro">{STUDIO_STEPS[index].intro}</p>
          </div>
          <SaveProjectButton
            draft={live.draft}
            projectName={site.projectName}
            onNameChange={projectName => setSite(current => ({ ...current, projectName }))}
            disabledReason={live.error}
            customerId={effectiveCustomer?.id}
            existingScenarioId={loadedProject?.id}
            existingSiteId={effectiveSiteId}
          />
        </header>

        {step === "project-setup" && (
          <div className="studio-stack">
            {loadedProject && (
              <div className="studio-loaded-project-banner" role="status">
                <span>Visual Designer for <strong>{loadedProject.name}</strong> ({loadedProject.siteName})</span>
                <Link href={`/workspace/projects/${loadedProject.id}`}>Back to project overview</Link>
              </div>
            )}
            {initialSite && !loadedProject && (
              <div className="studio-loaded-project-banner" role="status">
                <span>Designing for site <strong>{initialSite.name}</strong>{initialSite.customer ? ` (${initialSite.customer.name})` : ""}</span>
              </div>
            )}
            <div className="studio-field-grid">
              <label className="studio-field"><span>Project name</span><input value={site.projectName} maxLength={120} onChange={event => setSite({ ...site, projectName: event.target.value })} placeholder="Kisumu Health Centre solar" /></label>
              <label className="studio-field"><span>County</span>
                <select value={site.countySlug ?? ""} onChange={event => {
                  const chosen = COUNTIES.find(item => item.slug === event.target.value);
                  setSite({ ...site, countySlug: chosen?.slug ?? null, siteName: chosen ? `${chosen.name} County` : site.siteName });
                  if (chosen) setView({ center: [chosen.lng, chosen.lat], zoom: 15 });
                }}>
                  <option value="">{county && !site.countySlug ? `${county.name} (from the map)` : "Choose a county"}</option>
                  {[...COUNTIES].sort((a, b) => a.name.localeCompare(b.name)).map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                </select>
              </label>
              <div className="studio-field">
                <span>Panels go on</span>
                <div className="studio-segmented" role="group" aria-label="Panels go on">
                  <button type="button" aria-pressed={site.surface === "rooftop"} onClick={() => setSite({ ...site, surface: "rooftop" })}>A roof</button>
                  <button type="button" aria-pressed={site.surface === "ground"} onClick={() => setSite({ ...site, surface: "ground" })}>The ground</button>
                </div>
              </div>
            </div>
            <IndustryTemplatesBar onSelect={handleApplyTemplate} activeId={activeTemplateId} />
            {templateToast && <div className="studio-map-toast" role="status">{templateToast}</div>}
            <SiteMap
              ring={site.ring}
              onRingChange={ring => setSite(current => ({ ...current, ring }))}
              center={view.center}
              zoom={view.zoom}
              onViewChange={(center, zoom) => setView({ center, zoom })}
              surface={site.surface}
            />
            <p className="studio-answer" aria-live="polite">
              {capacity
                ? <>This {site.surface === "rooftop" ? "roof" : "land"} fits about <strong>{capacity.moduleCount} panels</strong>, so up to <strong>{capacity.maxKwp.toFixed(1)} kW of solar</strong>.</>
                : "No area drawn yet. You can skip this step; the system will then be sized from power use alone."}
            </p>
            {capacity && (
              <details className="studio-details">
                <summary>How we worked this out</summary>
                <div className="studio-kpis">
                  <Kpi label="Area drawn" value={`${Math.round(polygonAreaM2(site.ring)).toLocaleString("en-KE")} m²`} />
                  <Kpi label="Usable area" value={`${Math.round(capacity.usableAreaM2).toLocaleString("en-KE")} m²`} />
                  <Kpi label={`Panels (${panelWatts} W each)`} value={String(capacity.moduleCount)} />
                  <Kpi label="Most solar that fits" value={`${capacity.maxKwp.toFixed(1)} kWp`} />
                </div>
                <p className="studio-note">{site.surface === "rooftop" ? "We use 70% of a roof, leaving space for fire-access paths, edges and equipment." : "We use 50% of open land, leaving space between rows and for access tracks."} Confirm the layout on site.</p>
              </details>
            )}
          </div>
        )}

        {step === "load-profile" && <LoadProfileEditor load={load} onLoadChange={setLoad} ev={ev} onEvChange={setEv} />}

        {step === "solar-resource" && (
          <div className="studio-stack">
            {!draft.solarSource && sunshineStatus?.state !== "loading" && (
              <div className="studio-confirm" role="status">
                <p>No sunshine record is loaded for this site yet. Load the site&apos;s own record below, or use the Kenya average for now.</p>
                <button type="button" className="studio-button-quiet" onClick={() => patchDraft({ solarSource: KENYA_AVERAGE_SOURCE })}>Use the Kenya average</button>
              </div>
            )}
            <SolarResourceCard draft={draft} site={centroid} onDraftChange={patchSunshine} countyStatus={sunshineStatus} />
          </div>
        )}

        {step === "system-design" && (
          <div className="studio-stack">
            {live.sizing ? (
              <QuickQuotePanel
                sizing={live.sizing}
                catalog={catalog}
                draft={draft}
                onDraftChange={patchDraft}
                capacity={capacity}
                annualSavingsMajor={run?.preview.financial.savingsYear1Minor ? Math.round(run.preview.financial.savingsYear1Minor / 100) : null}
                paybackYears={run?.preview.financial.simplePaybackYears ?? null}
              />
            ) : <p className="studio-error" role="alert">{live.error}</p>}
            <div className="studio-field-grid">
              <label className="studio-check"><input type="checkbox" checked={draft.gridAvailable} onChange={event => patchDraft({ gridAvailable: event.target.checked })} /><span>Grid power is available</span></label>
              <label className="studio-check"><input type="checkbox" checked={draft.exportAllowed} onChange={event => patchDraft({ exportAllowed: event.target.checked })} /><span>Extra solar can be sold to the grid</span></label>
              <label className="studio-check">
                <input
                  type="checkbox"
                  checked={draft.hasGenerator}
                  onChange={event => {
                    const hasGenerator = event.target.checked;
                    const epraDieselMajor = Math.round(latestFuelPrices().dieselMinor) / 100;
                    patchDraft({
                      hasGenerator,
                      ...(hasGenerator && draft.fuelPricePerLMajor === 0 ? { fuelPricePerLMajor: epraDieselMajor } : {}),
                    });
                  }}
                />
                <span>The site has a backup generator</span>
              </label>
            </div>
            <div className="studio-field-grid">
              <NumberField label="Hours of backup power needed" value={draft.backupHours} min={0} max={72} step={0.5} onChange={backupHours => patchDraft({ backupHours })} />
              <NumberField label="Power to keep on in a blackout (kW)" value={draft.essentialLoadKw} min={0} max={100_000} step={0.5} onChange={essentialLoadKw => patchDraft({ essentialLoadKw })} />
            </div>
            <details className="studio-details">
              <summary>Engineering settings and equipment models</summary>
              <div className="studio-stack studio-details-body">
                {live.sizing && (
                  <div className="studio-kpis">
                    <Kpi label="Panels" value={`${live.sizing.pv.panelCount} x ${live.sizing.pv.panel.brand} ${live.sizing.pv.panel.watts} W`} />
                    <Kpi label="Inverter" value={`${live.sizing.inverter.units} x ${live.sizing.inverter.product.brand} ${live.sizing.inverter.product.model}`} />
                    <Kpi label="Battery" value={live.sizing.battery.product ? `${live.sizing.battery.modules} x ${live.sizing.battery.product.brand} ${live.sizing.battery.product.model}` : "None"} />
                    <Kpi label="What limits the solar size" value={live.sizing.recommendations.find(item => item.title.endsWith("kWp PV array"))?.bindingConstraint ?? "Design target"} />
                  </div>
                )}
                <div className="studio-field-grid">
                  <label className="studio-field"><span>System type</span>
                    <select value={draft.architecture} onChange={event => patchDraft({ architecture: event.target.value as PlanDraft["architecture"] })}>
                      <option value="auto">Choose for me</option><option value="hybrid">Hybrid (grid and battery)</option><option value="grid-tied">Grid-tied (no battery)</option><option value="off-grid">Off-grid</option>
                    </select>
                  </label>
                  <label className="studio-field"><span>Supply phase</span>
                    <select value={draft.phase} onChange={event => patchDraft({ phase: event.target.value as PlanDraft["phase"] })}>
                      <option value="auto">Choose for me</option><option value="1P">Single phase</option><option value="3P">Three phase</option>
                    </select>
                  </label>
                  <NumberField label="Panels compared with inverter (DC/AC ratio)" value={draft.dcAcRatio} min={0.8} max={2} step={0.05} onChange={dcAcRatio => patchDraft({ dcAcRatio })} />
                  <NumberField label="Battery depth of discharge (%)" value={draft.batteryDodPct} min={50} max={100} step={1} onChange={batteryDodPct => patchDraft({ batteryDodPct })} />
                </div>
                <fieldset className="studio-fieldset">
                  <legend>Cable lengths, one way (metres)</legend>
                  <div className="studio-field-grid">
                    <NumberField label="Panels to combiner" value={draft.pvStringRunM} min={1} max={500} step={1} onChange={pvStringRunM => patchDraft({ pvStringRunM })} />
                    <NumberField label="Combiner to inverter" value={draft.dcMainRunM} min={1} max={300} step={1} onChange={dcMainRunM => patchDraft({ dcMainRunM })} />
                    <NumberField label="Inverter to main board" value={draft.acRunM} min={1} max={500} step={1} onChange={acRunM => patchDraft({ acRunM })} />
                    <NumberField label="Battery to inverter" value={draft.batteryRunM} min={1} max={50} step={0.5} onChange={batteryRunM => patchDraft({ batteryRunM })} />
                  </div>
                </fieldset>
              </div>
            </details>
          </div>
        )}

        {step === "financial-model" && (
          <div className="studio-stack">
            <div className="studio-tariff-preset-card">
              <div className="studio-field-grid">
                <label className="studio-field">
                  <span>KPLC tariff schedule (EPRA gazetted)</span>
                  <select
                    value={selectedTariffId}
                    onChange={event => {
                      const nextSlug = event.target.value;
                      setSelectedTariffId(nextSlug);
                      const chosen = KPLC_SCHEDULES.find(item => item.slug === nextSlug);
                      if (!chosen) return;
                      patchDraft(extractScheduleRates(chosen, includeTariffAllIn));
                    }}
                  >
                    <option value="">Custom or enter from electricity bill</option>
                    {KPLC_SCHEDULES.map(schedule => {
                      const rates = extractScheduleRates(schedule, includeTariffAllIn);
                      return (
                        <option key={schedule.slug} value={schedule.slug}>
                          {schedule.customerClass} (KES {rates.peakPriceMajor.toFixed(2)}/kWh{rates.peakPriceMajor > rates.offPeakPriceMajor ? `, off-peak ${rates.offPeakPriceMajor.toFixed(2)}` : ""})
                        </option>
                      );
                    })}
                  </select>
                </label>
                <label className="studio-check">
                  <input
                    type="checkbox"
                    checked={includeTariffAllIn}
                    onChange={event => {
                      const allIn = event.target.checked;
                      setIncludeTariffAllIn(allIn);
                      const chosen = KPLC_SCHEDULES.find(item => item.slug === selectedTariffId);
                      if (!chosen) return;
                      patchDraft(extractScheduleRates(chosen, allIn));
                    }}
                  />
                  <span>Include KPLC fuel, forex, levies and 16% VAT (all-in billed rate)</span>
                </label>
              </div>
              <p className="studio-note">
                Pick a gazetted KPLC tariff category to fill in electricity and peak rates automatically, or type the exact rate from the site&apos;s bill below.
              </p>
              {selectedSchedule && includeTariffAllIn && (
                <TariffBreakdown
                  baseRateMinor={Math.min(...selectedSchedule.structure.energyWindows.map(window => window.pricePerKwhMinor))}
                  surcharges={selectedSchedule.structure.surcharges ?? KPLC_STANDARD_SURCHARGES}
                  label={selectedSchedule.structure.energyWindows.length > 1 ? "off-peak" : "billed"}
                />
              )}
            </div>
            <div className="studio-field-grid">
              <NumberField label="Electricity price (KES per kWh)" value={draft.offPeakPriceMajor} min={0} max={1000} step={0.5} onChange={offPeakPriceMajor => patchDraft({ offPeakPriceMajor, peakPriceMajor: Math.max(draft.peakPriceMajor, offPeakPriceMajor) })} />
              <NumberField label="Evening peak price (KES per kWh)" value={draft.peakPriceMajor} min={0} max={1000} step={0.5} onChange={peakPriceMajor => patchDraft({ peakPriceMajor })} />
              {draft.hasGenerator && (
                <NumberField
                  label={`Diesel price (KES per litre, EPRA Nairobi: ${(latestFuelPrices().dieselMinor / 100).toFixed(2)})`}
                  value={draft.fuelPricePerLMajor}
                  min={0}
                  max={1000}
                  step={0.5}
                  onChange={fuelPricePerLMajor => patchDraft({ fuelPricePerLMajor })}
                />
              )}
              {draft.exportAllowed && <NumberField label="Paid for power sold (KES per kWh)" value={draft.exportPricePerKwhMajor ?? 0} min={0} max={1000} step={0.5} onChange={value => patchDraft({ exportPricePerKwhMajor: value })} />}
            </div>
            {draft.offPeakPriceMajor === 0 && <p className="studio-note">Pick a KPLC schedule above or take the price per kWh from the latest electricity bill. Without it we cannot work out savings.</p>}
            <details className="studio-details">
              <summary>Cost and finance settings</summary>
              <div className="studio-stack studio-details-body">
                <label className="studio-check"><input type="checkbox" checked={draft.autoCost} onChange={event => patchDraft({ autoCost: event.target.checked })} /><span>Use our estimated cost for the equipment and installation</span></label>
                <div className="studio-field-grid">
                  {!draft.autoCost && <NumberField label="Total cost (KES)" value={draft.capexMajor} min={0} max={1e10} step={1000} onChange={capexMajor => patchDraft({ capexMajor })} />}
                  {!draft.autoCost && <NumberField label="Maintenance per year (KES)" value={draft.omPerYearMajor} min={0} max={1e9} step={1000} onChange={omPerYearMajor => patchDraft({ omPerYearMajor })} />}
                  <NumberField label="Peak price starts (hour)" value={draft.peakStartHour} min={0} max={23} step={1} onChange={peakStartHour => patchDraft({ peakStartHour })} />
                  <NumberField label="Peak price ends (hour)" value={draft.peakEndHour} min={1} max={24} step={1} onChange={peakEndHour => patchDraft({ peakEndHour })} />
                  <NumberField label="Cost of money, discount rate (%)" value={draft.discountRatePct} min={0} max={50} step={0.5} onChange={discountRatePct => patchDraft({ discountRatePct })} />
                  <NumberField label="Years to assess" value={draft.analysisYears} min={1} max={40} step={1} onChange={analysisYears => patchDraft({ analysisYears })} />
                  <NumberField label="Electricity price rise per year (%)" value={draft.escalationPct} min={-10} max={30} step={0.5} onChange={escalationPct => patchDraft({ escalationPct })} />
                </div>
                <h4 className="studio-subhead">Paying with a loan</h4>
                <div className="studio-field-grid">
                  <NumberField label="Share borrowed (%), 0 for cash" value={draft.debtFractionPct} min={0} max={100} step={5} onChange={debtFractionPct => patchDraft({ debtFractionPct })} />
                  {draft.debtFractionPct > 0 && <NumberField label="Loan interest (% a year)" value={draft.loanInterestRatePct} min={0} max={50} step={0.5} onChange={loanInterestRatePct => patchDraft({ loanInterestRatePct })} />}
                  {draft.debtFractionPct > 0 && <NumberField label="Loan term (years)" value={draft.loanTermYears} min={1} max={30} step={1} onChange={loanTermYears => patchDraft({ loanTermYears: Math.round(loanTermYears) })} />}
                </div>
              </div>
            </details>
          </div>
        )}

        {step === "simulation" && (
          <div className="studio-stack">
            {(!run || stale) && <PrerunChecklist checks={checks} onGoTo={setStep} />}
            <div className="studio-actions">
              <button type="button" className="studio-button" onClick={simulate} disabled={running || !canRun}>
                {running ? "Calculating..." : run ? "Calculate again" : "Calculate results"}
              </button>
              {stale && <span className="studio-note" role="status">You changed something. Calculate again to update the results.</span>}
            </div>
            {(runError ?? (!live.draft ? live.error : null)) && <p className="studio-error" role="alert">{runError ?? live.error}</p>}
            {run && <SimulationResults run={run} money={money} loan={{ debtPct: draft.debtFractionPct, ratePct: draft.loanInterestRatePct, years: draft.loanTermYears }} />}
          </div>
        )}

        {step === "results" && (
          run && sldContext ? (
            <div className="studio-stack">
              <section className="studio-next-choice" aria-labelledby="studio-next-title">
                <h3 id="studio-next-title">What next?</h3>
                <JourneyMini states={{ design: "done", details: "optional", results: "current", proposal: "todo", quotes: "todo" }} label="Your project so far" />
                <div className="studio-next-options">
                  <article>
                    <h4>Make the client proposal</h4>
                    <p>Save the design, confirm the electricity price, and the final results calculate. The proposal, PDF and Word documents come from them.</p>
                    <SaveProjectButton
                      draft={live.draft}
                      projectName={site.projectName}
                      onNameChange={projectName => setSite(current => ({ ...current, projectName }))}
                      disabledReason={live.error}
                      customerId={effectiveCustomer?.id}
                      existingScenarioId={loadedProject?.id}
                      existingSiteId={effectiveSiteId}
                      buttonLabel="Save, then calculate"
                    />
                  </article>
                  <article>
                    <h4>Go deeper in the full assessment</h4>
                    <p>Everything you entered here is carried over. Add the details that matter for a final decision, then calculate.</p>
                    <ContinueToAssessmentButton
                      draft={live.draft}
                      projectName={site.projectName}
                      customerId={effectiveCustomer?.id}
                      existingScenarioId={loadedProject?.id}
                      existingSiteId={effectiveSiteId}
                    />
                  </article>
                </div>
              </section>
              <SingleLineDiagram sizing={run.sizing} context={sldContext} scenarios={scenarios} canTender={canTender} defaultScenarioId={loadedProject?.id} />
            </div>
          ) : (
            <div className="studio-empty">
              <p>Calculate the results first. The wiring diagram and equipment list come from them.</p>
              <button type="button" className="studio-button" onClick={() => setStep("simulation")}>Go to results</button>
            </div>
          )
        )}

        <footer className="studio-stage-footer">
          <div className="studio-progress">
            <ol className="studio-dots" aria-hidden="true">
              {STUDIO_STEPS.map((item, position) => <li key={item.id} data-state={position < index ? "done" : position === index ? "current" : undefined} />)}
            </ol>
            <span>{index + 1} of {STUDIO_STEPS.length}</span>
            {storageOk && <span className="studio-autosave">Saved on this device</span>}
          </div>
          <div className="studio-hud" role="status" aria-live="polite">
            {/* A fresh design has only the example power use on step 1, so its sizes would be guesses. */}
            <HudItem label="Solar" value={!hudSized ? "after power use" : live.sizing ? `${live.sizing.pv.actualKwp.toFixed(1)} kW` : "n/a"} />
            <HudItem label="Battery" value={!hudSized ? "after power use" : live.sizing?.battery.product ? `${live.sizing.battery.nameplateKwh.toFixed(1)} kWh` : "none"} />
            <HudItem label="Cost" value={!hudSized ? "after power use" : live.sizing ? formatCurrencyAmount(live.sizing.cost.total, live.sizing.cost.currency, "KE", 0) : "n/a"} />
            <HudItem label="Pays back in" value={run && !stale && run.preview.financial.simplePaybackYears !== null ? `${run.preview.financial.simplePaybackYears.toFixed(1)} years` : "calculate"} />
            <HudItem label="Design grade" value={run && !stale ? run.assessment.grade : "calculate"} />
          </div>
          {missing.length > 0 && (
            <div className="studio-missing" id="studio-missing" role="status">
              <strong>To continue:</strong>
              <ul>{missing.map(item => <li key={item.id}>{item.label}</li>)}</ul>
            </div>
          )}
          <div className="studio-actions">
            <button type="button" className="studio-button-quiet" disabled={index === 0} onClick={() => setStep(STUDIO_STEPS[index - 1].id)}>Back</button>
            {index < STUDIO_STEPS.length - 1 ? (
              <button type="button" className="studio-button" disabled={missing.length > 0} aria-describedby={missing.length > 0 ? "studio-missing" : undefined} onClick={() => setStep(STUDIO_STEPS[index + 1].id)}>
                Next<span className="studio-next-label">: {STUDIO_STEPS[index + 1].label}</span>
              </button>
            ) : (
              <SaveProjectButton
                draft={live.draft}
                projectName={site.projectName}
                onNameChange={projectName => setSite(current => ({ ...current, projectName }))}
                disabledReason={live.error}
                customerId={effectiveCustomer?.id}
                existingScenarioId={loadedProject?.id}
                existingSiteId={effectiveSiteId}
              />
            )}
          </div>
        </footer>
      </section>

    </div>
  );
}

function SimulationResults({ run, money, loan }: { run: StudioRun; money: (minor: number) => string; loan: { debtPct: number; ratePct: number; years: number } }) {
  const { annual, months } = run.annual;
  const f = run.preview.financial;
  const verdict = investmentVerdict(f, money);
  const max = Math.max(1, ...months.map(month => Math.max(month.solarKwh, month.loadKwh + month.evKwh)));
  const hours = run.preview.hours;
  const hourMax = Math.max(1, ...hours.map(hour => Math.max(hour.solarAcKw, hour.loadKw + hour.evKw)));
  const checks = run.preview.warnings.filter(warning => warning.severity !== "info");
  return (
    <div className="studio-stack">
      <section className="studio-verdict" data-tone={verdict.tone} aria-labelledby="studio-verdict-title">
        <p className="studio-eyebrow">Estimate</p>
        <h3 id="studio-verdict-title">{verdict.headline}</h3>
        <p>{verdict.detail}</p>
      </section>
      <div className="studio-kpis studio-kpis-headline">
        <Kpi label="Upfront cost" value={money(run.inputs.financial.capexMinor)} />
        <Kpi label="Saving in year one" value={money(f.savingsYear1Minor)} tone={f.savingsYear1Minor > 0 ? "good" : "bad"} />
        <Kpi label="Pays for itself in" value={f.simplePaybackYears === null ? "Not within the period" : `${f.simplePaybackYears.toFixed(1)} years`} />
        <Kpi label="Power from solar" value={annual.renewableFrac === null ? "n/a" : `${Math.round(annual.renewableFrac * 100)}%`} />
      </div>

      <LoanCheck capexMinor={run.inputs.financial.capexMinor} savingsMinor={f.savingsYear1Minor} omMinor={run.inputs.financial.omPerYearMinor} {...loan} money={money} />

      <section className="studio-plain-block" aria-labelledby="studio-grade-title">
        <ScoreGauge score={run.assessment.score} grade={run.assessment.grade} />
        <div>
          <h3 id="studio-grade-title">How well it is designed</h3>
          <p>{assessmentSummary(run.assessment)}</p>
          <details className="studio-details">
            <summary>See how the grade is worked out</summary>
            <div className="studio-details-body"><DesignAssessmentCard assessment={run.assessment} /></div>
          </details>
        </div>
      </section>

      <section className="studio-stack" aria-labelledby="studio-what-if-title">
        <div>
          <h3 id="studio-what-if-title">What could change the result</h3>
          <p>{sensitivitySummary(run.sensitivity, money)}</p>
        </div>
        <SensitivityTornado result={run.sensitivity} money={money} />
      </section>

      {checks.length > 0 && (
        <section aria-labelledby="studio-checks-title">
          <h3 id="studio-checks-title">Check with your installer</h3>
          <ul className="studio-checks">
            {checks.map(warning => <li key={warning.code} data-status={warning.severity === "error" ? "fail" : "warn"}><span className="studio-check-badge">{warning.severity === "error" ? "Fix" : "Check"}</span><div><small>{warning.message}</small></div></li>)}
          </ul>
        </section>
      )}

      <details className="studio-details">
        <summary>Energy and technical details</summary>
        <div className="studio-stack studio-details-body">
          <div className="studio-kpis">
            <Kpi label="Solar made in a year" value={`${Math.round(annual.solarKwh).toLocaleString("en-KE")} kWh`} />
            <Kpi label="Per kW of panels" value={`${Math.round(annual.solarKwh / Math.max(run.sizing.pv.actualKwp, 1e-9)).toLocaleString("en-KE")} kWh`} />
            <Kpi label="Solar used on site" value={annual.selfConsumptionFrac === null ? "n/a" : `${(annual.selfConsumptionFrac * 100).toFixed(1)}%`} />
            <Kpi label="Bought from the grid" value={`${Math.round(annual.gridImportKwh).toLocaleString("en-KE")} kWh`} />
            <Kpi label="Demand not met" value={`${annual.unservedKwh.toFixed(0)} kWh`} tone={annual.unservedKwh > 1 ? "bad" : undefined} />
            <Kpi label="Battery full cycles" value={annual.equivalentBatteryCycles.toFixed(0)} />
            <Kpi label="Return on investment (IRR)" value={f.irrFrac === null ? "n/a" : `${(f.irrFrac * 100).toFixed(1)}%`} />
            <Kpi label="Lifetime value (NPV)" value={money(f.npvMinor)} tone={f.npvMinor >= 0 ? "good" : "bad"} />
            <Kpi label="Cost per solar kWh (LCOE)" value={f.lcoeMinorPerKwh === null ? "n/a" : `${money(f.lcoeMinorPerKwh)}`} />
          </div>
          <figure className="studio-chart">
            <svg viewBox="0 0 720 230" role="img" aria-label="Monthly solar generation against demand over the simulated year">
              {months.map((month, i) => {
                const solar = (month.solarKwh / max) * 170, demand = ((month.loadKwh + month.evKwh) / max) * 170;
                return (
                  <g key={month.month}>
                    <rect x={28 + i * 57} y={190 - solar} width={22} height={solar} rx={2} className="studio-solar-bar" />
                    <rect x={52 + i * 57} y={190 - demand} width={22} height={demand} rx={2} className="studio-demand-bar" />
                    <text x={51 + i * 57} y={208} textAnchor="middle" className="studio-axis">{MONTH_NAMES[i].slice(0, 3)}</text>
                  </g>
                );
              })}
            </svg>
            <figcaption><span className="studio-swatch studio-swatch-solar" /> Solar made <span className="studio-swatch studio-swatch-demand" /> Power used, kWh per month across a simulated year (every hour, 8,760 in all).</figcaption>
          </figure>
          <figure className="studio-chart">
            <svg viewBox="0 0 720 230" role="img" aria-label="A typical day: solar, power used, grid power and battery charge by hour">
              <polyline className="studio-line-solar" points={hours.map(hour => `${30 + hour.hour * 28},${190 - (hour.solarAcKw / hourMax) * 170}`).join(" ")} />
              <polyline className="studio-line-demand" points={hours.map(hour => `${30 + hour.hour * 28},${190 - ((hour.loadKw + hour.evKw) / hourMax) * 170}`).join(" ")} />
              <polyline className="studio-line-grid" points={hours.map(hour => `${30 + hour.hour * 28},${190 - (hour.gridImportKw / hourMax) * 170}`).join(" ")} />
              <polyline className="studio-line-soc" points={hours.map(hour => `${30 + hour.hour * 28},${190 - hour.socFrac * 170}`).join(" ")} />
              {[0, 6, 12, 18, 23].map(hour => <text key={hour} x={30 + hour * 28} y={208} textAnchor="middle" className="studio-axis">{String(hour).padStart(2, "0")}:00</text>)}
            </svg>
            <figcaption><span className="studio-swatch studio-swatch-solar" /> Solar <span className="studio-swatch studio-swatch-demand" /> Power used <span className="studio-swatch studio-swatch-grid" /> From the grid <span className="studio-swatch studio-swatch-soc" /> Battery charge (0 to 100%). A typical day.</figcaption>
          </figure>
        </div>
      </details>
    </div>
  );
}

function NumberField({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return (
    <label className="studio-field">
      <span>{label}</span>
      <input type="number" value={value} min={min} max={max} step={step} onChange={event => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next))); }} />
    </label>
  );
}

function HudItem({ label, value }: { label: string; value: string }) {
  return <div className="studio-hud-item"><span>{label}</span><strong>{value}</strong></div>;
}
