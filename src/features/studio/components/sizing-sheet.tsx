"use client";

import { useState } from "react";
import type { SizingCatalog } from "@/domain/sizing";
import { formatCurrencyAmount } from "@/lib/format";
import {
  sheetTabToStep,
  stepToSheetTab,
  type SizingSheetTab,
} from "../state-machines";
import type { StudioDesignState } from "../use-studio-design";
import { SingleLineDiagram } from "./single-line-diagram";
import type { TenderScenario } from "./tender-panel";
import { LiveResultColumn } from "./sheet/live-result-column";
import { PricesMoneyPanel } from "./sheet/prices-money-panel";
import { QuotationPanel } from "./sheet/quotation-panel";
import { ScenarioNotebookPanel } from "./sheet/scenario-notebook-panel";
import { SimulationEvidencePanel } from "./sheet/simulation-evidence-panel";
import { SitePowerPanel } from "./sheet/site-power-panel";
import { SunshinePanel } from "./sheet/sunshine-panel";
import { SystemOverridesPanel } from "./sheet/system-overrides-panel";

export { sheetTabToStep, stepToSheetTab, type SizingSheetTab };

interface Props {
  design: StudioDesignState;
  catalog: SizingCatalog;
  loadedScenarioId?: string;
  scenarios?: TenderScenario[];
  canTender?: boolean;
  activeTab?: SizingSheetTab;
  onTabChange?: (tab: SizingSheetTab) => void;
}

/**
 * Clean 3-workstation view of the Studio design:
 * Tab 1: System & Equipment (Panels A, B, C)
 * Tab 2: Tariffs & Quotation (Panels D, E)
 * Tab 3: Simulation, SLD & Risk (Panels F, G, H)
 * Plus a sticky PVsyst Live Result column on the right.
 * Shares 100% of state and live simulation with the Steps view.
 */
export function SizingSheet({
  design,
  catalog,
  loadedScenarioId,
  scenarios = [],
  canTender = false,
  activeTab: controlledTab,
  onTabChange,
}: Props) {
  const {
    step,
    site,
    setSite,
    county,
    view,
    setView,
    capacity,
    panelWatts,
    load,
    setLoad,
    ev,
    setEv,
    dailyKwh,
    peakKw,
    draft,
    patchDraft,
    patchSunshine,
    centroid,
    sunshineStatus,
    activeTemplateId,
    handleApplyTemplate,
    live,
    selectedTariffId,
    setSelectedTariffId,
    selectedSchedule,
    includeTariffAllIn,
    setIncludeTariffAllIn,
    hudSized,
    run,
    runError,
    running,
    effectiveCustomer,
    effectiveSiteId,
    currency,
    money,
    setLayout,
    setStep,
    setUserSized,
    pinnedScenarios,
    pinCurrentScenario,
    removeScenario,
    restoreScenario,
    sldContext,
    parameterStatus,
    calculationMachine,
  } = design;

  const [internalTab, setInternalTab] = useState<SizingSheetTab>(() => stepToSheetTab(step));
  const activeTab = controlledTab ?? internalTab;
  const selectTab = (tab: SizingSheetTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
    setStep(sheetTabToStep(tab, step));
  };

  const patchDraftAndSize = (patch: Partial<typeof draft>) => {
    setUserSized(true);
    patchDraft(patch);
  };

  const siteDemandStatus = parameterStatus.a.status;
  const solarResourceStatus = parameterStatus.b.status;
  const systemDesignStatus = parameterStatus.c.status;
  const tariffsQuotationStatus =
    parameterStatus.d.status === "missing" || parameterStatus.e.status === "missing"
      ? "missing"
      : parameterStatus.d.status === "check" || parameterStatus.e.status === "check"
        ? "check"
        : "ready";
  const simulationSldStatus =
    calculationMachine.phase === "simulation-failed"
      ? "missing"
      : !calculationMachine.isUpToDate
        ? "check"
        : "ready";

  const WORKFLOW_STAGES = [
    {
      id: "site-demand" as const,
      num: 1,
      title: "1. Site & Demand",
      desc: "Map outline, daily kWh & load curve",
      status: siteDemandStatus,
    },
    {
      id: "solar-resource" as const,
      num: 2,
      title: "2. Solar Resource",
      desc: "NASA satellite climatology & PSH",
      status: solarResourceStatus,
    },
    {
      id: "system-design" as const,
      num: 3,
      title: "3. System & Equipment",
      desc: "Panels, inverter, battery & overrides",
      status: systemDesignStatus,
    },
    {
      id: "tariffs-quotation" as const,
      num: 4,
      title: "4. Tariffs & Quotation",
      desc: "KPLC schedules, financing & BoQ",
      status: tariffsQuotationStatus,
    },
    {
      id: "simulation-sld" as const,
      num: 5,
      title: "5. Simulation & SLD",
      desc: "8,760h dispatch, 2D SLD & RFQ",
      status: simulationSldStatus,
    },
  ] as const;

  const STAGE_ORDER = ["site-demand", "solar-resource", "system-design", "tariffs-quotation", "simulation-sld"] as const;
  const currentStageIndex = STAGE_ORDER.indexOf(activeTab as typeof STAGE_ORDER[number]);
  const prevStage = currentStageIndex > 0 ? WORKFLOW_STAGES[currentStageIndex - 1] : null;
  const nextStage = currentStageIndex >= 0 && currentStageIndex < WORKFLOW_STAGES.length - 1 ? WORKFLOW_STAGES[currentStageIndex + 1] : null;

  const showSiteDemand = activeTab === "site-demand" || activeTab === "system" || activeTab === "all";
  const showSolarResource = activeTab === "solar-resource" || activeTab === "system" || activeTab === "all";
  const showSystemDesign = activeTab === "system-design" || activeTab === "system" || activeTab === "all";
  const showTariffsQuotation = activeTab === "tariffs-quotation" || activeTab === "financials" || activeTab === "all";
  const showSimulationSld = activeTab === "simulation-sld" || activeTab === "simulation" || activeTab === "all";

  const averagePsh = draft.monthlyPeakSunHours
    ? (draft.monthlyPeakSunHours.reduce((sum, val) => sum + val, 0) / 12).toFixed(1)
    : "5.4";

  const isHybrid = Boolean(
    (live.sizing?.battery.product && live.sizing.battery.nameplateKwh > 0) ||
    ((draft.installedBatteryBanks ?? 0) > 0) ||
    draft.backupHours > 0,
  );

  return (
    <div className="studio-sheet">
      <div className="studio-sheet-main">
        <div className="studio-sheet-hero-strip" aria-label="Project configuration at a glance">
          <div className="studio-sheet-hero-chip">
            <span className="studio-sheet-hero-chip-icon" aria-hidden="true">📍</span>
            <div>
              <small>Location</small>
              <strong>{county?.name ? `${county.name} County` : "Kenya national avg"}</strong>
            </div>
          </div>
          <div className="studio-sheet-hero-chip">
            <span className="studio-sheet-hero-chip-icon" aria-hidden="true">⚡</span>
            <div>
              <small>Daily demand</small>
              <strong>{dailyKwh > 0 ? `${dailyKwh.toFixed(0)} kWh/day (${peakKw.toFixed(1)} kW)` : "Not set"}</strong>
            </div>
          </div>
          <div className="studio-sheet-hero-chip">
            <span className="studio-sheet-hero-chip-icon" aria-hidden="true">☀️</span>
            <div>
              <small>Solar resource</small>
              <strong>{averagePsh} PSH ({draft.solarSource ? "Satellite" : "Market avg"})</strong>
            </div>
          </div>
          <div className="studio-sheet-hero-chip">
            <span className="studio-sheet-hero-chip-icon" aria-hidden="true">🎯</span>
            <div>
              <small>Architecture</small>
              <strong>{isHybrid ? "Hybrid BESS" : "Grid-Tied Solar"}</strong>
            </div>
          </div>
        </div>

        <div className="studio-sheet-tab-bar" role="tablist" aria-label="Sizing Workstations">
          {WORKFLOW_STAGES.map((stg) => {
            const isActive = activeTab === stg.id || (activeTab === "system" && stg.num <= 3);
            return (
              <button
                key={stg.id}
                type="button"
                role="tab"
                id={`tab-btn-${stg.id}`}
                aria-controls={`tab-panel-${stg.id}`}
                aria-selected={isActive}
                className={`studio-sheet-tab-pill ${isActive ? "is-active" : ""}`}
                onClick={() => selectTab(stg.id)}
              >
                <span className="studio-sheet-tab-dot" data-status={stg.status} />
                <span className="studio-sheet-tab-text">
                  <strong>{stg.title}</strong>
                  <small>{stg.desc}</small>
                </span>
              </button>
            );
          })}

          <button
            type="button"
            role="tab"
            id="tab-btn-all"
            aria-controls="tab-panel-all"
            aria-selected={activeTab === "all"}
            className={`studio-sheet-tab-pill studio-sheet-tab-all ${activeTab === "all" ? "is-active" : ""}`}
            onClick={() => selectTab("all")}
            title="Show all sections in a continuous view"
          >
            <span className="studio-sheet-tab-text">
              <strong>Show All</strong>
              <small>Continuous sheet</small>
            </span>
          </button>
        </div>

        {showSiteDemand && (
          <div id="tab-panel-site-demand" role="tabpanel" aria-labelledby="tab-btn-site-demand" className="studio-sheet-tab-content">
            <SitePowerPanel
              site={site}
              onSiteChange={setSite}
              county={county}
              view={view}
              onViewChange={setView}
              capacity={capacity}
              panelWatts={panelWatts}
              load={load}
              onLoadChange={setLoad}
              ev={ev}
              onEvChange={setEv}
              dailyKwh={dailyKwh}
              peakKw={peakKw}
              draft={draft}
              onDraftChange={patchDraftAndSize}
            />
          </div>
        )}

        {showSolarResource && (
          <div id="tab-panel-solar-resource" role="tabpanel" aria-labelledby="tab-btn-solar-resource" className="studio-sheet-tab-content">
            <SunshinePanel
              draft={draft}
              site={centroid}
              onSunshineChange={patchSunshine}
              countyStatus={sunshineStatus}
            />
          </div>
        )}

        {showSystemDesign && (
          <div id="tab-panel-system-design" role="tabpanel" aria-labelledby="tab-btn-system-design" className="studio-sheet-tab-content">
            <SystemOverridesPanel
              draft={draft}
              onDraftChange={patchDraftAndSize}
              sizing={live.sizing}
              sizingError={live.error}
              catalog={catalog}
              capacity={capacity}
            />
          </div>
        )}

        {showTariffsQuotation && (
          <div id="tab-panel-tariffs-quotation" role="tabpanel" aria-labelledby="tab-btn-tariffs-quotation" className="studio-sheet-tab-content">
            <PricesMoneyPanel
              draft={draft}
              onDraftChange={patchDraftAndSize}
              selectedTariffId={selectedTariffId}
              onSelectTariffId={setSelectedTariffId}
              selectedSchedule={selectedSchedule}
              includeTariffAllIn={includeTariffAllIn}
              onIncludeTariffAllInChange={setIncludeTariffAllIn}
            />

            <QuotationPanel
              draft={draft}
              onDraftChange={patchDraftAndSize}
              sizing={live.sizing}
            />
          </div>
        )}

        {showSimulationSld && (
          <div id="tab-panel-simulation-sld" role="tabpanel" aria-labelledby="tab-btn-simulation-sld" className="studio-sheet-tab-content">
            <SimulationEvidencePanel run={run} money={money} />

            <ScenarioNotebookPanel
              scenarios={pinnedScenarios}
              onPinCurrent={pinCurrentScenario}
              onRestore={restoreScenario}
              onRemove={removeScenario}
              canPin={Boolean(live.sizing)}
              currency={currency}
              money={money}
            />

            {run && sldContext && (
              <section className="studio-sheet-panel" id="sheet-panel-h" aria-labelledby="sheet-panel-h-title">
                <header className="studio-sheet-panel-head">
                  <span className="studio-sheet-letter" aria-hidden="true">H</span>
                  <div className="studio-sheet-panel-title-wrap">
                    <h3 id="sheet-panel-h-title">Single-line diagram and supplier RFQ</h3>
                    <p className="studio-note">
                      Live electrical single-line schematic (SVG/PDF) and supplier tender package synchronized with your design.
                    </p>
                  </div>
                </header>
                <SingleLineDiagram
                  sizing={run.sizing}
                  context={sldContext}
                  scenarios={scenarios}
                  canTender={canTender}
                  defaultScenarioId={loadedScenarioId}
                />
              </section>
            )}
          </div>
        )}

        <footer className="studio-stage-footer">
          <div className="studio-progress">
            <span>{currentStageIndex >= 0 ? `Stage ${currentStageIndex + 1} of 5` : "All Stages"}</span>
            <span className="studio-autosave" title="All changes saved to your browser">Autosaved</span>
          </div>
          <div className="studio-hud">
            {live.sizing && (
              <>
                <div className="studio-hud-item">
                  <span>Solar</span>
                  <strong>{live.sizing.pv.actualKwp.toFixed(1)} kWp</strong>
                </div>
                <div className="studio-hud-item">
                  <span>Battery</span>
                  <strong>{live.sizing.battery.product ? `${live.sizing.battery.nameplateKwh} kWh` : "None"}</strong>
                </div>
                <div className="studio-hud-item">
                  <span>Total w/ VAT</span>
                  <strong>{formatCurrencyAmount(Math.round(live.sizing.cost.total), currency, "KE", 0)}</strong>
                </div>
                {run?.preview.financial.simplePaybackYears !== null && run?.preview.financial.simplePaybackYears !== undefined && (
                  <div className="studio-hud-item">
                    <span>Payback</span>
                    <strong>{run.preview.financial.simplePaybackYears.toFixed(1)} yrs</strong>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="studio-actions">
            {prevStage && (
              <button
                type="button"
                className="studio-button-quiet"
                onClick={() => selectTab(prevStage.id)}
              >
                ← Back: {prevStage.title}
              </button>
            )}
            {nextStage && (
              <button
                type="button"
                className="studio-button"
                onClick={() => selectTab(nextStage.id)}
              >
                Next: {nextStage.title} →
              </button>
            )}
          </div>
        </footer>
      </div>

      <LiveResultColumn
        hudSized={hudSized}
        sizing={live.sizing}
        sizingError={live.error}
        run={run}
        runError={runError}
        running={running}
        draft={draft}
        liveDraft={live.draft}
        dailyKwh={dailyKwh}
        peakKw={peakKw}
        projectName={site.projectName}
        onNameChange={projectName => setSite(current => ({ ...current, projectName }))}
        customerId={effectiveCustomer?.id}
        existingScenarioId={loadedScenarioId}
        existingSiteId={effectiveSiteId}
        money={money}
        onOpenDrawingStep={() => {
          selectTab("simulation-sld");
          setStep("results");
          window.setTimeout(() => {
            document.getElementById("sheet-panel-h")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 50);
        }}
        onPinScenario={() => pinCurrentScenario()}
        pinnedCount={pinnedScenarios.length}
      />
    </div>
  );
}
