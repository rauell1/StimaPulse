"use client";

import type { SizingCatalog } from "@/domain/sizing";
import type { StudioDesignState } from "../use-studio-design";
import { LiveResultColumn } from "./sheet/live-result-column";
import { PricesMoneyPanel } from "./sheet/prices-money-panel";
import { QuotationPanel } from "./sheet/quotation-panel";
import { ScenarioNotebookPanel } from "./sheet/scenario-notebook-panel";
import { SimulationEvidencePanel } from "./sheet/simulation-evidence-panel";
import { SitePowerPanel } from "./sheet/site-power-panel";
import { SunshinePanel } from "./sheet/sunshine-panel";
import { SystemOverridesPanel } from "./sheet/system-overrides-panel";

interface Props {
  design: StudioDesignState;
  catalog: SizingCatalog;
  loadedScenarioId?: string;
}

/**
 * One-page, live and overridable view of the Studio design (Panels A to E
 * on the left, sticky Live Result column on the right). Shares the same
 * `StudioDesignState` as the Steps view with zero duplicated calculation rules.
 */
export function SizingSheet({ design, catalog, loadedScenarioId }: Props) {
  const {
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
  } = design;

  const patchDraftAndSize = (patch: Partial<typeof draft>) => {
    setUserSized(true);
    patchDraft(patch);
  };

  return (
    <div className="studio-sheet">
      <div className="studio-sheet-main">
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

        <ScenarioNotebookPanel
          scenarios={pinnedScenarios}
          onPinCurrent={pinCurrentScenario}
          onRestore={restoreScenario}
          onRemove={removeScenario}
          canPin={Boolean(live.sizing)}
          currency={currency}
          money={money}
        />

        <SimulationEvidencePanel run={run} money={money} />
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
        onSwitchToSteps={() => setLayout("steps")}
        onOpenDrawingStep={() => {
          setStep("results");
          setLayout("steps");
        }}
        onPinScenario={() => pinCurrentScenario()}
        pinnedCount={pinnedScenarios.length}
      />
    </div>
  );
}
