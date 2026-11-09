"use client";

import { useState } from "react";
import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";
import { JourneyMini } from "@/features/workspace/components/journey-mini";
import { MONTH_NAMES } from "@/domain/solar-resource";
import type { SizingCatalog } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { COUNTIES } from "../county-sunshine";
import { investmentVerdict, assessmentSummary, sensitivitySummary } from "@/domain/plain-language";
import { formatCurrencyAmount } from "@/lib/format";
import { polygonAreaM2 } from "../geo";
import type { StudioRun } from "../simulation";
import { STUDIO_STEPS, type StudioStepId } from "../types";
import { LoadProfileEditor } from "./load-profile-editor";
import { DesignAssessmentCard } from "./design-assessment";
import { SensitivityTornado } from "./sensitivity-tornado";
import type { StudioPrefill } from "../prefill";
import { PrerunChecklist, ScoreGauge } from "./results-visuals";
import { ContinueToAssessmentButton, SaveProjectButton } from "./save-project-button";
import { SingleLineDiagram } from "./single-line-diagram";
import { SiteMap } from "./site-map";
import { Kpi } from "./kpi";
import { SolarResourceCard } from "./solar-resource-card";
import { QuickQuotePanel } from "./quick-quote-panel";
import { LoanCheck, TariffBreakdown } from "./finance-checks";
import { IndustryTemplatesBar } from "./industry-templates";
import { QuotationPanel } from "./sheet/quotation-panel";
import { ScenarioNotebookPanel } from "./sheet/scenario-notebook-panel";
import { SimulationEvidencePanel } from "./sheet/simulation-evidence-panel";
import { SystemOverridesPanel } from "./sheet/system-overrides-panel";
import {
  SizingSheet,
  sheetTabToStep,
  stepToSheetTab,
  type SizingSheetTab,
} from "./sizing-sheet";
import type { TenderScenario } from "./tender-panel";
import { KPLC_STANDARD_SURCHARGES } from "@/domain/tariffs";
import { latestFuelPrices } from "@/domain/fuel-prices";
import {
  extractScheduleRates,
  KENYA_AVERAGE_SOURCE,
  KPLC_SCHEDULES,
  STORAGE_KEY,
  useStudioDesign,
  type LoadedStudioProject,
  type StudioLayout,
} from "../use-studio-design";

export type { LoadedStudioProject } from "../use-studio-design";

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
  /** Initial view layout ('steps' or 'sheet') from URL query param. */
  initialLayout?: StudioLayout;
}

/** Seven-stage design workbench and one-page Sizing sheet view. */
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
  initialLayout,
}: Props) {
  const design = useStudioDesign({
    initialDraft,
    catalog,
    customer,
    loadedProject,
    initialTemplateId,
    initialSite,
    prefill,
    initialLayout,
  });

  const {
    step,
    setStep,
    layout,
    setLayout,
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
    parameterStatus,
  } = design;

  const [sheetTab, setSheetTab] = useState<SizingSheetTab>(() => stepToSheetTab(step));

  const switchLayout = (nextLayout: StudioLayout) => {
    if (nextLayout === "sheet") {
      setSheetTab(stepToSheetTab(step));
      setLayout("sheet");
    } else {
      setStep(sheetTabToStep(sheetTab, step));
      setLayout("steps");
    }
  };

  const selectStep = (nextStep: StudioStepId) => {
    setStep(nextStep);
    setSheetTab(stepToSheetTab(nextStep));
  };

  const parameterTabMap: Record<string, SizingSheetTab> = {
    "sheet-panel-a": "system",
    "sheet-panel-b": "system",
    "sheet-panel-c": "system",
    "sheet-panel-d": "financials",
    "sheet-panel-e": "financials",
    "sheet-panel-f": "simulation",
    "sheet-panel-g": "simulation",
  };

  const parameterStepMap: Record<string, StudioStepId> = {
    "sheet-panel-a": "project-setup",
    "sheet-panel-b": "solar-resource",
    "sheet-panel-c": "system-design",
    "sheet-panel-d": "financial-model",
    "sheet-panel-e": "financial-model",
    "sheet-panel-f": "simulation",
    "sheet-panel-g": "simulation",
  };

  const stepStatusMap: Record<StudioStepId, typeof parameterStatus.a> = {
    "project-setup": parameterStatus.a,
    "load-profile": parameterStatus.a,
    "solar-resource": parameterStatus.b,
    "system-design": parameterStatus.c,
    "financial-model": parameterStatus.d,
    "simulation": parameterStatus.g,
    "results": parameterStatus.g,
  };

  return (
    <div className="studio" data-layout={layout}>
      <nav className="studio-steps" aria-label="Studio stages">
        <div className="studio-rail-head">
          <Link className="studio-rail-brand" href="/workspace" aria-label="StimaPulse workspace overview">
            <span className="studio-rail-logo"><LogoMark size={22} stroke="#275D4A" /></span>
            <span><strong>StimaPulse</strong><small>Project step 1: Design</small></span>
          </Link>
          {organizationName && <span className="studio-rail-org" title="Active organization">{organizationName}{customer ? <small>For {customer.name}</small> : null}</span>}
        </div>
        {layout === "sheet" ? (
          <div className="studio-rail-sheet-jumps">
            <span className="studio-rail-section-label">Parameters (PVsyst checklist)</span>
            <ul>
              {[
                parameterStatus.a,
                parameterStatus.b,
                parameterStatus.c,
                parameterStatus.d,
                parameterStatus.e,
                parameterStatus.f,
                parameterStatus.g,
              ].map(p => {
                const dot = p.status === "ready" ? "🟢" : p.status === "check" ? "🟡" : "🔴";
                return (
                  <li key={p.id}>
                    <a
                      href={`#${p.id}`}
                      onClick={() => {
                        const target = parameterTabMap[p.id];
                        if (target && sheetTab !== "all") {
                          setSheetTab(target);
                        }
                        const mappedStep = parameterStepMap[p.id];
                        if (mappedStep) {
                          setStep(mappedStep);
                        }
                      }}
                    >
                      <span className="studio-step-number" data-status={p.status} aria-hidden="true">
                        {p.letter}
                      </span>
                      <span>
                        <strong>{dot} {p.label}</strong>
                        <small>{p.badge} · {p.detail}</small>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
            {parameterStatus.actionRequired && (
              <div className="studio-rail-action-required" role="status">
                <span className="studio-rail-action-badge">Action needed</span>
                <p>{parameterStatus.actionRequired}</p>
              </div>
            )}
            <div className="studio-rail-switch-wrap">
              <button
                type="button"
                className="studio-rail-mode-switch"
                onClick={() => switchLayout("steps")}
              >
                <span>Switch to 5-step guided wizard</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <ol>
              {STUDIO_STEPS.map((item, position) => {
                const stepStatus = stepStatusMap[item.id];
                const dot = stepStatus.status === "ready" ? "🟢" : stepStatus.status === "check" ? "🟡" : "🔴";
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={item.id === step ? "step" : undefined}
                      onClick={() => selectStep(item.id)}
                      data-done={position < index || undefined}
                      disabled={position > reachable}
                      title={position > reachable ? "Finish the earlier steps first" : undefined}
                    >
                      <span className="studio-step-number" data-status={stepStatus.status} aria-hidden="true">
                        {position < index ? "✓" : position + 1}
                      </span>
                      <span>
                        <strong>{dot} {item.label}</strong>
                        <small>{stepStatus.badge} · {item.hint}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {parameterStatus.actionRequired && (
              <div className="studio-rail-action-required" role="status">
                <span className="studio-rail-action-badge">Action needed</span>
                <p>{parameterStatus.actionRequired}</p>
              </div>
            )}
            <div className="studio-rail-switch-wrap">
              <button
                type="button"
                className="studio-rail-mode-switch"
                onClick={() => switchLayout("sheet")}
              >
                <span>Switch to one-page sizing sheet</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </>
        )}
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
        <p className="studio-crumb">
          <span>StimaPulse</span>
          <span>{loadedProject ? loadedProject.name : "New project"}</span>
          <span>Design</span>
          <strong>{layout === "sheet" ? "Sizing sheet" : STUDIO_STEPS[index].label}</strong>
        </p>
        <header className="studio-stage-header">
          <div>
            <p className="studio-eyebrow">
              {layout === "sheet" ? "One-page sizing workbook" : `Step ${index + 1} of ${STUDIO_STEPS.length}`}
            </p>
            <h2 id="studio-stage-title">
              {layout === "sheet" ? "Sizing sheet" : STUDIO_STEPS[index].label}
            </h2>
            <p className="studio-intro">
              {layout === "sheet"
                ? "Every input, equipment override, quotation line and the simulated year on one screen."
                : STUDIO_STEPS[index].intro}
            </p>
          </div>
          <div className="studio-header-actions">
            <div className="studio-segmented" role="group" aria-label="Studio view">
              <button
                type="button"
                aria-pressed={layout === "steps"}
                onClick={() => switchLayout("steps")}
              >
                Steps
              </button>
              <button
                type="button"
                aria-pressed={layout === "sheet"}
                onClick={() => switchLayout("sheet")}
              >
                Sheet
              </button>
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
          </div>
        </header>

        {layout === "sheet" ? (
          <SizingSheet
            design={design}
            catalog={catalog}
            loadedScenarioId={loadedProject?.id}
            scenarios={scenarios}
            canTender={canTender}
            activeTab={sheetTab}
            onTabChange={setSheetTab}
          />
        ) : (
          <>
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
                <SystemOverridesPanel
                  draft={draft}
                  onDraftChange={patchDraft}
                  sizing={live.sizing}
                  sizingError={live.error}
                  catalog={catalog}
                  capacity={capacity}
                />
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
                <QuotationPanel
                  draft={draft}
                  onDraftChange={patchDraft}
                  sizing={live.sizing}
                />
              </div>
            )}

            {step === "simulation" && (
              <div className="studio-stack">
                {(!run || stale) && <PrerunChecklist checks={checks} onGoTo={selectStep} />}
                <div className="studio-actions">
                  <button type="button" className="studio-button" onClick={simulate} disabled={running || !canRun}>
                    {running ? "Calculating..." : run ? "Calculate again" : "Calculate results"}
                  </button>
                  {stale && <span className="studio-note" role="status">You changed something. Calculate again to update the results.</span>}
                </div>
                {(runError ?? (!live.draft ? live.error : null)) && <p className="studio-error" role="alert">{runError ?? live.error}</p>}
                {run && (
                  <>
                    <SimulationEvidencePanel run={run} money={money} />
                    <SimulationResults run={run} money={money} loan={{ debtPct: draft.debtFractionPct, ratePct: draft.loanInterestRatePct, years: draft.loanTermYears }} />
                  </>
                )}
                <ScenarioNotebookPanel
                  scenarios={pinnedScenarios}
                  onPinCurrent={pinCurrentScenario}
                  onRestore={restoreScenario}
                  onRemove={removeScenario}
                  canPin={Boolean(live.sizing)}
                  currency={currency}
                  money={money}
                />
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
                  <button type="button" className="studio-button" onClick={() => selectStep("simulation")}>Go to results</button>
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
                <button type="button" className="studio-button-quiet" disabled={index === 0} onClick={() => selectStep(STUDIO_STEPS[index - 1].id)}>Back</button>
                {index < STUDIO_STEPS.length - 1 ? (
                  <button type="button" className="studio-button" disabled={missing.length > 0} aria-describedby={missing.length > 0 ? "studio-missing" : undefined} onClick={() => selectStep(STUDIO_STEPS[index + 1].id)}>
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
          </>
        )}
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
