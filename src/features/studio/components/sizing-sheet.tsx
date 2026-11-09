"use client";

import { useState } from "react";
import type { SizingCatalog } from "@/domain/sizing";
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

  const systemStatus =
    parameterStatus.a.status === "missing" || parameterStatus.c.status === "missing"
      ? "missing"
      : parameterStatus.a.status === "check" || parameterStatus.b.status === "check"
        ? "check"
        : "ready";

  const financialsStatus =
    parameterStatus.e.status === "missing"
      ? "missing"
      : parameterStatus.d.status === "check"
        ? "check"
        : "ready";

  const simulationStatus =
    calculationMachine.phase === "simulation-failed"
      ? "missing"
      : !calculationMachine.isUpToDate
        ? "check"
        : "ready";

  const showSystem = activeTab === "system" || activeTab === "all";
  const showFinancials = activeTab === "financials" || activeTab === "all";
  const showSimulation = activeTab === "simulation" || activeTab === "all";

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

        <div className="studio-sheet-tab-bar" role="tablist" aria-label="Sizing Sheet Workstations">
          <button
            type="button"
            role="tab"
            id="tab-btn-system"
            aria-controls="tab-panel-system"
            aria-selected={activeTab === "system"}
            className={`studio-sheet-tab-pill ${activeTab === "system" ? "is-active" : ""}`}
            onClick={() => selectTab("system")}
          >
            <span className="studio-sheet-tab-dot" data-status={systemStatus} />
            <span className="studio-sheet-tab-text">
              <strong>1. System & Equipment</strong>
              <small>Site, sunshine, panels, inverter & battery</small>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-btn-financials"
            aria-controls="tab-panel-financials"
            aria-selected={activeTab === "financials"}
            className={`studio-sheet-tab-pill ${activeTab === "financials" ? "is-active" : ""}`}
            onClick={() => selectTab("financials")}
          >
            <span className="studio-sheet-tab-dot" data-status={financialsStatus} />
            <span className="studio-sheet-tab-text">
              <strong>2. Tariffs & Quotation</strong>
              <small>EPRA tariffs, turnkey BoQ & Kenyan VAT</small>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-btn-simulation"
            aria-controls="tab-panel-simulation"
            aria-selected={activeTab === "simulation"}
            className={`studio-sheet-tab-pill ${activeTab === "simulation" ? "is-active" : ""}`}
            onClick={() => selectTab("simulation")}
          >
            <span className="studio-sheet-tab-dot" data-status={simulationStatus} />
            <span className="studio-sheet-tab-text">
              <strong>3. Simulation & Risk</strong>
              <small>24h dispatch, sensitivity tornado & scenarios</small>
            </span>
          </button>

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

        {showSystem && (
          <div id="tab-panel-system" role="tabpanel" aria-labelledby="tab-btn-system" className="studio-sheet-tab-content">
            <div className="studio-sheet-top-pair">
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
                activeTemplateId={activeTemplateId}
                onSelectTemplate={handleApplyTemplate}
              />
              <SunshinePanel
                draft={draft}
                site={centroid}
                onSunshineChange={patchSunshine}
                countyStatus={sunshineStatus}
              />
            </div>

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

        {showFinancials && (
          <div id="tab-panel-financials" role="tabpanel" aria-labelledby="tab-btn-financials" className="studio-sheet-tab-content">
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

        {showSimulation && (
          <div id="tab-panel-simulation" role="tabpanel" aria-labelledby="tab-btn-simulation" className="studio-sheet-tab-content">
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
        onSwitchToSteps={() => {
          setStep(sheetTabToStep(activeTab, step));
          setLayout("steps");
        }}
        onOpenDrawingStep={() => {
          selectTab("simulation");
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
