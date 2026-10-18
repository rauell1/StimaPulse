"use client";

import { useEquipmentCatalog } from "@/features/equipment/use-equipment-catalog";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { SolarStudyControls } from "./solar-study-controls";
import { ApplianceLoadBuilder } from "./appliance-load-builder";
import { solarStudySchema } from "@/domain/solar-science";
import { useAssessmentDraft } from "./use-assessment-draft";
import { useRouter } from "next/navigation";
import type { ProjectDocumentExtraction } from "@/features/uploads/components/auto-fill-button";
import { SecureUploadZone } from "@/features/uploads/components/secure-upload-zone";

import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { LOAD_SHAPES, type LoadShapeId } from "@/domain/load-profiles";
import {
  defaultDraft,
  marketFor,
  resolveAutomaticDraft,
  draftToSizingRequest,
  withMarket,
  type PlanDraft,
} from "@/features/workspace/plan-draft";
import {
  SIMULATION_SESSION_STORAGE_KEY,
  serializeSimulationSession,
} from "@/features/workspace/simulation-session";
import { solarResourceFor } from "@/domain/solar-resource";
import type { ApprovedTariffRate } from "@/domain/market-data";
import type { ReviewedTariffProfile } from "@/domain/tariffs";
import { analyzeSizingSensitivityReport, DEFAULT_SIZING_CATALOG, type SizingCatalog } from "@/domain/sizing";
import { EV_FLEET_PRESETS } from "@/domain/mobility";
import { localeForCountry } from "@/lib/format";
import { SaveScenarioForm, type SiteOption } from "./save-scenario-form";
import { ProjectDocuments, type ProjectDocumentAsset } from "./project-documents";
import { BatteryPerformanceSummary } from "./battery-performance";
import { tariffEvidencePreset } from "../tariff-evidence-preset";
import { EquipmentCompatibility } from "./equipment-compatibility";
import { EquipmentSelection } from "./equipment-selection";
import { WorkbookSizingOptions } from "./workbook-sizing-options";
import { MarketFeedbackPrompt } from "./market-feedback";
import { NumberField, RooftopShadingControl, SeasonalSolarEditor, Toggle, isFlatSolarOverride } from "./assessment-controls";
import { latestFuelPrices } from "@/domain/fuel-prices";
import { systemSummarySentence } from "@/features/workspace/system-summary";

/** "Main campus plan, Oct 2026": a starting name people can keep or change. */
function suggestedAssessmentName(projectName: string | undefined) {
  if (!projectName) return "";
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" }).format(new Date());
  return `${projectName} plan, ${month}`;
}

// Parts that are not on screen when the assessment opens load on demand,
// which keeps the first load of /workspace/plan smaller.
const PreviewPanel = dynamic(() => import("./preview-panel").then((m) => m.PreviewPanel), { loading: () => <p role="status">Preparing your estimate…</p> });
const TariffInspector = dynamic(() => import("./tariff-inspector").then((m) => m.TariffInspector));
const SolarLookup = dynamic(() => import("./solar-lookup").then((m) => m.SolarLookup));
const BomDetails = dynamic(() => import("./bom-details").then((m) => m.BomDetails));
const MeasuredLoadImport = dynamic(() => import("./measured-load-import").then((m) => m.MeasuredLoadImport));

function RecommendationCard({ draft, catalog }: { draft: PlanDraft; catalog: SizingCatalog }) {
  // Sizing and the sensitivity cases are the heaviest work on this step;
  // recompute them only when the draft or catalog changes.
  const result = useMemo(() => {
    try {
      const sizing = resolveAutomaticDraft(draft, catalog).sizing;
      return { sizing, report: analyzeSizingSensitivityReport(draftToSizingRequest(draft), catalog), errorMessage: null };
    } catch (error) {
      return { sizing: null, report: null, errorMessage: error instanceof Error ? error.message : "Check the design inputs." };
    }
  }, [draft, catalog]);
  const { sizing, errorMessage } = result;
  if (!sizing || !result.report) {
    return <p className="auth-error" role="alert">A buildable recommendation is not available: {errorMessage}</p>;
  }
  const battery = sizing.battery.product
    ? `${sizing.battery.modules} x ${sizing.battery.product.model}`
    : "No battery required";
  const { cases: sensitivity, excluded: sensitivityExcluded } = result.report;
  const market = marketFor(draft.countryCode);
  const locale = localeForCountry(draft.countryCode);
  const cost = draft.autoCost && sizing.cost.total > 0
    ? { currency: sizing.cost.currency, amount: sizing.cost.total }
    : !draft.autoCost && draft.capexMajor > 0
      ? { currency: market.currency, amount: draft.capexMajor }
      : null;
  const checks = [...sizing.constraints, ...sizing.warnings];
  return (
    <section className="sizing-summary" aria-label="Automatic system recommendation">
      <div className="system-plain-summary">
        <p className="eyebrow">Suggested system</p>
        <p className="system-plain-sentence">
          {systemSummarySentence({
            solarKwp: sizing.pv.actualKwp,
            batteryKwh: sizing.battery.usableKwh,
            currency: cost?.currency ?? market.currency,
            cost: cost?.amount ?? null,
            locale,
          })}
        </p>
        <p className="field-hint">
          {cost ? (draft.autoCost ? "Budget price including VAT, from our equipment price list. " : "Using the cost you entered. ") : ""}
          {sizing.battery.backupHoursAtEndOfLife !== null ? `Backup lasts about ${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} hours, even when the battery is older. ` : ""}
          You can change anything in step 1 or below.
        </p>
        {sizing.warnings.length > 0 && (
          <p className="system-plain-checks">{sizing.warnings.length === 1 ? "1 equipment check" : `${sizing.warnings.length} equipment checks`} for your installer, listed under View details below.</p>
        )}
      </div>
      <details className="engineering-details system-details">
        <summary>View details: models, checks and sizing notes</summary>
        <div className="system-details-body">
          <div className="sim-section-head">
            <div>
              <p>Exact equipment from the catalog</p>
              <h3>{sizing.architecture} {sizing.phase} system</h3>
            </div>
            <span>{sizing.catalogVersion}</span>
          </div>
          <dl className="sizing-grid">
            <div><dt>Solar</dt><dd>{sizing.pv.panelCount} x {sizing.pv.panel.model}</dd><small>{sizing.pv.actualKwp.toFixed(1)} kWp</small></div>
            <div><dt>Inverter</dt><dd>{sizing.inverter.units} x {sizing.inverter.product.model}</dd><small>{sizing.inverter.acKw.toFixed(1)} kW AC</small></div>
            <div><dt>Battery</dt><dd>{battery}</dd><small>{sizing.battery.usableKwh.toFixed(1)} kWh usable</small></div>
            <div><dt>Available backup</dt><dd>{sizing.battery.backupHoursAtEndOfLife === null ? "Not requested" : `${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} hours`}</dd><small>At end-of-life capacity</small></div>
          </dl>
          <BatteryPerformanceSummary sizing={sizing} />
          <EquipmentCompatibility sizing={sizing} />
          {checks.length > 0 && (
            <>
              <h4>Sizing notes and checks</h4>
              <ul className="constraint-list">
                {sizing.constraints.map((c) => <li key={c}>{c}</li>)}
                {sizing.warnings.map((w) => <li key={w} className="sizing-warning">{w}</li>)}
              </ul>
            </>
          )}
          {sizing.recommendations.length > 0 && (
            <div className="recommendation-why">
              <h4>Why this recommendation</h4>
              {sizing.recommendations.map((item) => (
                <article key={item.title}>
                  <strong>{item.title}</strong>
                  <p>{item.why}</p>
                  <small>Binding basis: {item.bindingConstraint}. {item.confirmation}</small>
                </article>
              ))}
            </div>
          )}
          <details className="engineering-details engineering-details-spaced">
            <summary>Design sensitivities</summary>
            <div className="compare-table-wrap">
              <table className="report-table sens-table">
                <caption className="visually-hidden">System sizing sensitivity comparison</caption>
                <thead><tr><th scope="col">Scenario</th><th scope="col">PV</th><th scope="col">Inverter</th><th scope="col">Battery</th><th scope="col">Cost</th></tr></thead>
                <tbody>
                  {sensitivity.map((item) => (
                    <tr key={item.id}>
                      <td className="sens-case">{item.label}</td>
                      <td>{item.pvKwp.toFixed(1)} kWp</td>
                      <td>{item.inverterAcKw.toFixed(1)} kW</td>
                      <td>{item.batteryUsableKwh.toFixed(1)} kWh</td>
                      <td>{item.currency} {item.capex.toLocaleString("en")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sensitivityExcluded.length > 0 && (
              <ul className="sensitivity-exclusions">
                {sensitivityExcluded.map((item) => (
                  <li key={item.id}>
                    <strong>{item.label}</strong> not shown: {item.reason}
                  </li>
                ))}
              </ul>
            )}
          </details>
        </div>
      </details>
    </section>
  );
}

export function PlanStepper({
  sites,
  scenarioId,
  scenarioName,
  initialDraft,
  approvedTariffs,
  regionalTariffs,
  tariffUpdatedAt,
  surchargesEffectiveFrom,
  tariffSourceUnavailable,
  googleAvailable = false,
  eeaRestricted = false,
  catalog: initialCatalog = DEFAULT_SIZING_CATALOG,
  orgAssets = [],
  initialSiteId,
}: {
  sites: SiteOption[];
  initialSiteId?: string;
  scenarioId?: string;
  scenarioName?: string;
  initialDraft?: PlanDraft | null;
  approvedTariffs?: Record<string, ApprovedTariffRate>;
  regionalTariffs?: readonly ReviewedTariffProfile[];
  tariffUpdatedAt?: string | null;
  surchargesEffectiveFrom?: string;
  tariffSourceUnavailable?: boolean;
  googleAvailable?: boolean;
  eeaRestricted?: boolean;
  catalog?: SizingCatalog;
  orgAssets?: ProjectDocumentAsset[];
}) {
  const [step, setStep] = useState(0);
  const stepNames = ["Your power needs", "Your system", "Review and calculate"];
  function goToStep(next: number) {
    setStep(next);
    requestAnimationFrame(() => document.getElementById(`assessment-step-${next}`)?.focus());
  }

  const router = useRouter();
  const initialProjectId = sites.some(site => site.id === initialSiteId) ? initialSiteId! : sites[0]?.id ?? "";
  const approvedRateFor = (countryCode: string) => approvedTariffs?.[countryCode]?.rateMajor;
  // A new draft starts in the project's country; a saved draft keeps the market it stored.
  const [draft, setDraft] = useState<PlanDraft>(() => {
    if (initialDraft) return initialDraft;
    const country = sites.find(site => site.id === initialProjectId)?.countryCode;
    return country ? withMarket(defaultDraft(), country, approvedRateFor(country)) : defaultDraft();
  });
  const equipmentCatalog = useEquipmentCatalog(initialCatalog, draft.countryCode);
  const catalog = equipmentCatalog.catalog ?? initialCatalog;
  const [showEv, setShowEv] = useState(() => (initialDraft?.evChargerCount ?? 0) > 0);
  const [selectedSiteId, setSelectedSiteId] = useState(initialProjectId);
  // New assessments start with a name from the project; it follows the
  // project choice until the person types their own.
  const [assessmentName, setAssessmentName] = useState(() => scenarioName ?? suggestedAssessmentName(sites.find(site => site.id === initialProjectId)?.name));
  const [nameEdited, setNameEdited] = useState(Boolean(scenarioName));
  const [publishing, setPublishing] = useState(false);
  const draftKey = scenarioId ? `scenario:${scenarioId}` : `new:${initialProjectId}`;
  const autosave = useAssessmentDraft(draftKey, {draft, name: assessmentName, siteId: selectedSiteId, step}, restored => {
    setDraft(restored.draft); setAssessmentName(restored.name); setNameEdited(true); setSelectedSiteId(restored.siteId);
    setStep(restored.step); setShowEv(restored.draft.evChargerCount > 0);
  }, publishing);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [documentSummary, setDocumentSummary] = useState<string | null>(null);

  function update<K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  const handleUploadSuccess = () => { router.refresh(); };

  function changeMarket(countryCode: string) {
    setDraft((d) => withMarket(d, countryCode, approvedRateFor(countryCode)));
  }

  function changeProject(siteId: string) {
    setSelectedSiteId(siteId);
    if (!nameEdited) setAssessmentName(suggestedAssessmentName(sites.find(site => site.id === siteId)?.name));
    const country = sites.find(site => site.id === siteId)?.countryCode;
    if (country) changeMarket(country);
  }

  const applyDocumentAnalysis = (data: ProjectDocumentExtraction) => {
    setUploadError(null);
    setDocumentSummary(data.projectSummary ?? null);
    setDraft((d) => ({ ...d,
      ...(data.countryCode ? { countryCode: data.countryCode } : {}),
      ...(data.energyDemandKwhPerDay != null ? { dailyLoadKwh: data.energyDemandKwhPerDay } : {}),
      ...(data.peakLoadKw != null ? { peakLoadKw: data.peakLoadKw } : {}),
      ...(data.essentialLoadKw != null ? { essentialLoadKw: data.essentialLoadKw } : {}),
      ...(data.backupHours != null ? { backupHours: data.backupHours } : {}),
      ...(data.utilityTariffRate != null ? { offPeakPriceMajor: data.utilityTariffRate } : {}),
      ...(data.solarTargetCapacityKw != null ? { pvKwp: data.solarTargetCapacityKw } : {}),
      ...(data.batteryTargetCapacityKwh != null ? { batteryKwh: data.batteryTargetCapacityKwh } : {}),
      ...(data.batteryPowerKw != null ? { batteryPowerKw: data.batteryPowerKw } : {}),
      ...(data.inverterCapacityKw != null ? { inverterAcKw: data.inverterCapacityKw } : {}),
      ...(data.budget != null ? { capexMajor: data.budget } : {}),
      ...(data.evChargerCount != null ? { evChargerCount: data.evChargerCount } : {}),
      ...(data.evChargerPowerKw != null ? { evChargerPowerKw: data.evChargerPowerKw } : {}),
    }));
    if (data.evChargerCount) setShowEv(true);
  };

  const market = marketFor(draft.countryCode);
  const projectCountry = sites.find(site => site.id === selectedSiteId)?.countryCode;
  const inverterBrands = [...new Set(catalog.inverters.filter(inv => !inv.profile).map((inv) => inv.brand))].sort();

  const topLevelSizing = useMemo(() => {
    if (!equipmentCatalog.ready) return undefined;
    try { return resolveAutomaticDraft(draft, catalog).sizing; } catch { return undefined; }
  }, [draft, catalog, equipmentCatalog.ready]);

  return (
    <>
      {initialDraft && JSON.stringify(draft) !== JSON.stringify(initialDraft) && <p role="status">Inputs changed. Calculate again to update your saved results; the estimate below reflects your edits.</p>}
      <div className="draft-save-status" role="status" aria-live="polite">
        <span>{publishing ? "Saving your assessment…" : autosave.label}</span>
        {autosave.hasError && <button type="button" className="text-link" onClick={() => void autosave.retry()}>Retry saving</button>}
        {autosave.conflict && <button type="button" className="text-link" onClick={autosave.reload}>Reload latest draft</button>}
      </div>
      {!equipmentCatalog.ready && <p role="status">{equipmentCatalog.error ?? "Loading equipment for this market..."}{equipmentCatalog.error && <button type="button" onClick={equipmentCatalog.retry}>Retry equipment lookup</button>}</p>}
      <fieldset className="assessment-editor" disabled={!autosave.ready || autosave.conflict} inert={publishing}>
      <nav className="assessment-steps" aria-label="Assessment steps">
        {stepNames.map((name, index) => (
          <button key={name} type="button" aria-current={step === index ? "step" : undefined} onClick={() => goToStep(index)}>
            <span aria-hidden="true">{index + 1}.</span> {name}
          </button>
        ))}
      </nav>
      <p className="ws-muted">{step < 2 ? `Step ${step + 1} of 3. Calculate my system is on the last step.` : "Step 3 of 3. Check the details, then select Calculate my system."}</p>
      <div className="plan-calculator guided-assessment">
      {/* Column A: Inputs */}
      <div className="calc-col calc-col-inputs" hidden={step !== 0}>
        <div className="calc-col-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="calc-col-num">1</span>
            <h2 id="assessment-step-0" tabIndex={-1}>Your power needs</h2>
          </div>
          <span style={{ textAlign: "right" }}>Start with your electricity bill</span>
        </div>
        <div className="calc-section assessment-project-section">
          {sites.length > 0 ? (
            <label className="assessment-project-field">
              <span className="field-name">Project</span>
              <select value={selectedSiteId} onChange={(e) => changeProject(e.target.value)} disabled={!!scenarioId} aria-describedby="assessment-project-hint">
                {sites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name} ({site.systems.join(" + ")})
                  </option>
                ))}
              </select>
              <small className="field-hint" id="assessment-project-hint">
                {scenarioId ? "This option belongs to this project." : "Choose which project this assessment is for."} Prices and sunlight use {market.label} ({market.currency}).
              </small>
            </label>
          ) : null}
          {projectCountry && projectCountry !== draft.countryCode ? (
            <p className="report-note" role="status">
              This assessment uses {market.label} while the project is in {marketFor(projectCountry).label}.{" "}
              <button type="button" className="link-button" onClick={() => changeMarket(projectCountry)}>Use {marketFor(projectCountry).label}</button>
            </p>
          ) : null}
        </div>

        <div className="assessment-section-grid">

        <div className="calc-section assessment-upload-section">
          <h3 className="assessment-upload-title">Upload your bill or documents (optional)</h3>
          <p className="assessment-upload-text">
            A photo or PDF of your electricity bill helps fill in your answers. Check the details before using them.
          </p>
          <SecureUploadZone 
            onUploadSuccess={() => { setUploadError(null); handleUploadSuccess(); }}
            onUploadError={(e) => setUploadError(e)} 
          />
          <ProjectDocuments assets={orgAssets} onExtracted={applyDocumentAnalysis} />
          {uploadError && (
            <p style={{ color: "red", fontSize: 13, marginTop: 12 }}>
              Error: {uploadError}
            </p>
          )}
          {documentSummary && (
            <div role="status" style={{ background: "var(--soft)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 13, marginTop: 12, padding: 12 }}>
              <strong>AI project brief</strong>
              <p style={{ margin: "6px 0 0" }}>{documentSummary}</p>
            </div>
          )}
        </div>

        <div className="assessment-section-column">
        {/* Section: Grid & Tariff */}
        <details className="calc-section" open>
          <summary>Electricity supply and price</summary>
          <MarketFeedbackPrompt market={market} />
          <div className="calc-section-body">
            <Toggle label="Grid connection available" checked={draft.gridAvailable} onChange={(v) => update("gridAvailable", v)} />
            {draft.gridAvailable && (
              <>
                <div className="calc-grid-2col">
                  <NumberField label="Electricity price" suffix={`${market.currency}/kWh`} value={draft.offPeakPriceMajor} step={0.5} onChange={(v) => update("offPeakPriceMajor", v)} blankWhenZero placeholder="From your bill" hint="The price per kWh on your electricity bill." />
                  <NumberField label="Peak-hour price" suffix={`${market.currency}/kWh, ${draft.peakStartHour}:00-${draft.peakEndHour}:00`} value={draft.peakPriceMajor} step={0.5} onChange={(v) => update("peakPriceMajor", v)} hint="Leave 0 if you pay one price all day." />
                </div>
                <div className="calc-grid-2col">
                  <NumberField label="Demand charge" suffix={`${market.currency}/kW/mo`} value={draft.demandChargePerKwMajor ?? 0} step={10} onChange={(v) => update("demandChargePerKwMajor", v === 0 ? null : v)} hint="Only if your bill charges per kW each month. Otherwise leave 0." />
                  <NumberField label="Outage duration" suffix="hours" value={draft.outageDurationHours} max={24} onChange={(v) => update("outageDurationHours", Math.round(v))} hint="Typical power cut length. Leave 0 if power rarely goes off." />
                </div>
                {draft.outageDurationHours > 0 ? (
                  <NumberField label="Outage start" suffix="hour of day" value={draft.outageStartHour} max={23} onChange={(v) => update("outageStartHour", Math.round(v))} />
                ) : null}

                {/* Collapsible Regional Tariff Inspector */}
                <details className="calc-tariff-inspector-drawer">
                  <summary className="calc-tariff-inspector-summary">
                    <span>Look up official electricity prices</span>
                    <small>Find your price in the official schedules, or check a bill total</small>
                  </summary>
                  <div className="calc-tariff-inspector-body">
                    <TariffInspector
                      profiles={regionalTariffs}
                      updatedAt={tariffUpdatedAt}
                      surchargesEffectiveFrom={surchargesEffectiveFrom}
                      sourceUnavailable={tariffSourceUnavailable}
                      countryCode={market.countryCode}
                      currency={market.currency}
                      offPeakPriceMajor={draft.offPeakPriceMajor}
                      peakPriceMajor={draft.peakPriceMajor}
                      demandChargePerKwMajor={draft.demandChargePerKwMajor}
                      peakStartHour={draft.peakStartHour}
                      peakEndHour={draft.peakEndHour}
                      onApplyTariff={(tariff) => {
                        update("offPeakPriceMajor", tariff.offPeakPriceMajor);
                        update("peakPriceMajor", tariff.peakPriceMajor);
                        update("demandChargePerKwMajor", tariff.demandChargePerKwMajor);
                        update("peakStartHour", tariff.peakStartHour);
                        update("peakEndHour", tariff.peakEndHour);
                      }}
                    />
                  </div>
                </details>

                {(() => {
                  const approved = approvedTariffs?.[market.countryCode];
                  if (!approved) return null;
                  const applied = draft.offPeakPriceMajor === approved.rateMajor;
                  return (
                    <div className={`approved-tariff-note${applied ? " applied" : ""}`} style={{ marginBottom: "12px" }}>
                      <strong>{applied ? "Using the reviewed price" : "Reviewed price on record"}</strong>
                      <p>{approved.rateMajor} {market.currency}/kWh &middot; {approved.sourceTitle} &middot; v{approved.version}</p>
                      {!applied && (
                        <button type="button" className="link-button" onClick={() => update("offPeakPriceMajor", approved.rateMajor)}>Use this price</button>
                      )}
                    </div>
                  );
                })()}

                <Toggle label="Can sell extra solar to the grid" checked={draft.exportAllowed} onChange={(v) => update("exportAllowed", v)} />
                {draft.exportAllowed && (
                  <div className="calc-export-fields" style={{ padding: "10px 12px", background: "#f8faf6", borderRadius: "8px", border: "1px solid #dbe3d6", marginTop: "4px" }}>
                    <div className="calc-grid-2col">
                      <label>
                        <span className="field-name">Export limit</span>
                        <select
                          value={draft.exportCapMode}
                          onChange={(e) => {
                            const mode = e.target.value as PlanDraft["exportCapMode"];
                            update("exportCapMode", mode);
                            if (mode === "kw" && draft.exportCapKw === null) update("exportCapKw", 1);
                            if (mode === "pct-of-pv" && draft.exportCapPctOfPv === null) update("exportCapPctOfPv", 20);
                          }}
                        >
                          <option value="none">No export limit</option>
                          <option value="kw">Fixed kW cap</option>
                          <option value="pct-of-pv">% of PV capacity</option>
                        </select>
                      </label>
                      <NumberField label="Feed-in rate" suffix={`${market.currency}/kWh`} value={draft.exportPricePerKwhMajor ?? 0} step={0.5} onChange={(v) => update("exportPricePerKwhMajor", v === 0 ? null : v)} hint="Compensation per kWh exported." />
                    </div>
                    {draft.exportCapMode === "kw" && (
                      <NumberField label="Export limit" suffix="kW" value={draft.exportCapKw ?? 0} step={0.5} onChange={(v) => update("exportCapKw", v)} hint="Solar surplus above this threshold is curtailed." />
                    )}
                    {draft.exportCapMode === "pct-of-pv" && (
                      <NumberField label="Export limit" suffix="% of PV capacity" value={draft.exportCapPctOfPv ?? 20} step={5} max={100} onChange={(v) => update("exportCapPctOfPv", v)} hint="e.g. 20% reflects rooftop solar policy." />
                    )}
                    <label style={{ marginTop: "6px" }}>
                      <span className="field-name">How exported power is paid</span>
                      <select value={draft.netting} onChange={(e) => update("netting", e.target.value as PlanDraft["netting"])}>
                        <option value="feed-in">Feed-in credit (each kWh compensated)</option>
                        <option value="net-metering">Net metering (exports offset imports)</option>
                      </select>
                    </label>
                  </div>
                )}
              </>
            )}
          </div>
        </details>

        {/* Section: Site & Solar */}
        <details className="calc-section assessment-location-section" open>
          <summary>Location and sunshine</summary>
          <div className="calc-section-body">
            <p className="field-hint">Sunlight starts with a regional estimate. Review it if you have measurements for this location.</p>
            <SolarStudyControls draft={draft} update={update} />
            <details className="simple-disclosure"><summary>Adjust sunlight estimates (optional)</summary><SeasonalSolarEditor draft={draft} update={update} /></details>
            <details className="simple-disclosure">
              <summary>Use a different market (advanced)</summary>
              <label>
                <span className="field-name">Market</span>
                <select value={draft.countryCode} onChange={(e) => changeMarket(e.target.value)}>
                  {SUPPORTED_MARKETS.map((m) => (
                    <option key={m.countryCode} value={m.countryCode}>
                      {m.label} ({m.currency})
                    </option>
                  ))}
                </select>
                <small className="field-hint">This normally follows the project&apos;s country. Change it only to assess the project under another market&apos;s prices and sunlight.</small>
              </label>
            </details>
            <details className="solar-override">
              <summary>Use your own sunlight measurements</summary>
              <NumberField
                label="Sun hours per day"
                suffix="kWh/m2/day"
                value={draft.peakSunHours}
                step={0.1}
                max={14}
                onChange={(v) => {
                  update("peakSunHours", v);
                  update("monthlyPeakSunHours", new Array(12).fill(v));
                  update("monthlyAmbientTempC", new Array(12).fill(draft.ambientTempC));
                  update("solarSource", "user-input");
                  update("solarDatasetVersion", null);
                }}
                hint="Applies a flat value across all months; the market seasonal profile is otherwise used."
              />
              <SolarLookup
                googleAvailable={googleAvailable}
                eeaRestricted={eeaRestricted}
                onResult={(result) => {
                  update("peakSunHours", result.peakSunHours);
                  if (result.monthlyAmbientTempC) {
                    update("ambientTempC", result.monthlyAmbientTempC[0]);
                    update("monthlyAmbientTempC", result.monthlyAmbientTempC);
                  }
                  update("monthlyPeakSunHours", result.monthlyPeakSunHours);
                  update("solarSource", result.source);
                  update("solarDatasetVersion", result.datasetVersion);
                  update("solarIrradianceBasis", result.irradianceBasis);
                  update("solarStudy", solarStudySchema.parse({ ...draft.solarStudy, latitude: result.latitude, longitude: result.longitude, locationConfirmed:true }));
                }}
              />
              <RooftopShadingControl draft={draft} update={update} />
              <NumberField
                label="Daytime temperature"
                suffix="°C"
                value={draft.ambientTempC}
                min={-20}
                max={55}
                onChange={(v) => {
                  update("ambientTempC", v);
                  update("monthlyAmbientTempC", new Array(12).fill(v));
                  update("solarSource", "user-input");
                  update("solarDatasetVersion", null);
                }}
              />
              {isFlatSolarOverride(draft) && (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    const seasonal = solarResourceFor(draft.countryCode);
                    update("monthlyPeakSunHours", seasonal.monthlyPeakSunHours);
                    update("monthlyAmbientTempC", seasonal.monthlyAmbientTempC);
                    update("solarSource", null);
                    update("solarDatasetVersion", null);
                  }}
                >
                  Restore {market.label} seasonal profile
                </button>
              )}
            </details>
          </div>
        </details>
        </div>

        {/* Section: Electricity use and backup */}
        <details className="calc-section" open>
          <summary>Electricity use and backup</summary>
          <div className="calc-section-body">
            <NumberField label="Daily electricity use" hint="Find the kWh used on your electricity bill and divide by the number of days. Starting values are estimates; replace them with your own." suffix="kWh/day" value={draft.dailyLoadKwh} step={1} onChange={(v) => update("dailyLoadKwh", v)} />
            <ApplianceLoadBuilder onApply={profile=>{ update("measuredLoadKwByHour",profile.hourlyKw);update("measuredLoadSource",profile.source);update("dailyLoadKwh",profile.dailyKwh);update("peakLoadKw",profile.peakKw); }} />
            <NumberField label="Highest power needed" suffix="kW" value={draft.peakLoadKw} step={0.5} onChange={(v) => update("peakLoadKw", v)} hint="Everything that can run at the same time." />
            <NumberField label="Power needed during an outage" suffix="kW" value={draft.essentialLoadKw} step={0.5} max={draft.peakLoadKw} onChange={(v) => update("essentialLoadKw", v)} hint="Only what must keep running in a power cut." />
            <NumberField label="How long should backup last?" suffix="hours" value={draft.backupHours} step={0.5} max={168} onChange={(v) => update("backupHours", v)} />
            <label>
              <span className="field-name">When do you use most electricity?</span>
              <select value={draft.loadShape} onChange={(e) => update("loadShape", e.target.value as LoadShapeId)}>
                {Object.entries(LOAD_SHAPES).map(([id, s]) => (
                  <option key={id} value={id}>{s.label}</option>
                ))}
              </select>
              <small className="field-hint">Used unless you upload meter readings.</small>
            </label>
            <MeasuredLoadImport onImport={(profile) => {
              update("measuredLoadKwByHour", profile.hourlyKw);
              update("measuredLoadSource", profile.source);
              update("dailyLoadKwh", profile.dailyKwh);
              update("peakLoadKw", profile.peakKw);
            }} />
            {draft.measuredLoadSource ? <p className="report-note">Using load profile from {draft.measuredLoadSource}.</p> : null}

            {/* EV Charging - optional toggle */}
            <div className="calc-ev-toggle">
              <Toggle
                label="EV charging on site"
                checked={showEv}
                onChange={(v) => {
                  setShowEv(v);
                  if (!v) {
                    update("evChargerCount", 0);
                    update("evDaytimeFlexibleKwh", 0);
                    update("evEveningKwh", 0);
                  }
                }}
              />
              {showEv && (
                <div className="calc-ev-fields">
                  <label>
                    <span className="field-name">Typical charging setup</span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const preset = EV_FLEET_PRESETS.find((p) => p.id === e.target.value);
                        if (preset) {
                          update("evChargerCount", preset.chargerCount);
                          update("evChargerPowerKw", preset.chargerPowerKw);
                          update("evDaytimeFlexibleKwh", preset.daytimeFlexibleKwh);
                          update("evEveningKwh", preset.eveningKwh);
                        }
                      }}
                    >
                      <option value="">Enter my own numbers</option>
                      {EV_FLEET_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.chargerCount}x {p.chargerPowerKw} kW)
                        </option>
                      ))}
                    </select>
                    <small className="field-hint">Or pick a typical setup, such as a boda boda charging stage or a delivery depot.</small>
                  </label>
                  <NumberField label="Number of chargers" value={draft.evChargerCount} onChange={(v) => update("evChargerCount", Math.round(v))} />
                  <NumberField label="Charger power" suffix="kW" value={draft.evChargerPowerKw} step={0.5} onChange={(v) => update("evChargerPowerKw", v)} />
                  <NumberField label="Daytime solar charging" suffix="kWh/day, 08:00-17:00" value={draft.evDaytimeFlexibleKwh} onChange={(v) => update("evDaytimeFlexibleKwh", v)} hint="Charging that can move to the sunny hours." />
                  <NumberField label="Evening charging" suffix="kWh/day, 18:00-23:00" value={draft.evEveningKwh} onChange={(v) => update("evEveningKwh", v)} hint="Charging that has to happen in the evening." />
                </div>
              )}
            </div>
          </div>
        </details>

        </div>
      </div>

      {/* Column B: Equipment */}
      <div className="calc-col calc-col-equipment" hidden={step !== 1}>
        <div className="calc-col-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="calc-col-num">2</span>
            <h2 id="assessment-step-1" tabIndex={-1}>Your system</h2>
          </div>
          <span style={{ textAlign: "right" }}>Suggested from your answers</span>
        </div>
        <div className="calc-section-body">
          {equipmentCatalog.ready && <RecommendationCard draft={draft} catalog={catalog} />}
          <h3 className="system-change-title">Change the system</h3>
          <Toggle label="Suggest a system for me" checked={draft.autoSize} onChange={(v) => update("autoSize", v)} />
          {!draft.autoSize && (
            <div className="ws-form" style={{ marginTop: 8 }}>
              
              <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', marginBottom: '8px', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '150px' }}>
                  <NumberField label="Solar array size" suffix="kWp DC" value={draft.pvKwp} step={0.5} onChange={(v) => update("pvKwp", v)} />
                </div>
                <div style={{ paddingBottom: '12px', color: '#666', fontWeight: 500 }}>OR</div>
                <div style={{ flex: 1, minWidth: '150px' }}>
                  <label>
                    <span className="field-name">Work out from roof area <small>(m²)</small></span>
                    <input 
                      type="number" 
                      placeholder="e.g. 60"
                      onChange={(e) => {
                        const sqm = parseFloat(e.target.value);
                        if (!isNaN(sqm) && sqm > 0) update("pvKwp", Math.round((sqm / 6) * 10) / 10);
                      }} 
                    />
                  </label>
                </div>
              </div>

              <NumberField label="Inverter" suffix="kW AC" value={draft.inverterAcKw} step={0.5} onChange={(v) => update("inverterAcKw", v)} />
              <NumberField label="Battery capacity" suffix="usable kWh" value={draft.batteryKwh} step={0.5} onChange={(v) => update("batteryKwh", v)} />
              <NumberField label="Battery power" suffix="kW" value={draft.batteryPowerKw} step={0.5} onChange={(v) => update("batteryPowerKw", v)} />
              <NumberField label="Battery reserve" suffix="%" value={draft.reservePct} max={80} onChange={(v) => update("reservePct", v)} />
            </div>
          )}
          {equipmentCatalog.ready && <EquipmentSelection draft={draft} catalog={catalog} onChange={patch => setDraft({ ...draft, ...patch })} />}
          <WorkbookSizingOptions draft={draft} onChange={(patch) => setDraft({ ...draft, ...patch })} />

          <details className="engineering-details" style={{ marginTop: 8 }}>
            <summary>Engineering options</summary>
            <div className="ws-form" style={{ padding: 16, maxWidth: "none" }}>
              <label><span className="field-name">Architecture</span><select value={draft.architecture} onChange={(e) => update("architecture", e.target.value as PlanDraft["architecture"])}><option value="auto">Automatic</option><option value="hybrid">Hybrid</option><option value="grid-tied">Grid-tied</option><option value="off-grid">Off-grid</option></select></label>
              <label><span className="field-name">Phase</span><select value={draft.phase} onChange={(e) => update("phase", e.target.value as PlanDraft["phase"])}><option value="auto">Automatic</option><option value="1P">Single phase</option><option value="3P">Three phase</option></select></label>
              <label><span className="field-name">Inverter brand</span><select value={draft.preferredBrand} onChange={(e) => update("preferredBrand", e.target.value)}><option value="auto">Best catalog match</option>{inverterBrands.map((brand) => <option key={brand} value={brand}>{brand}</option>)}</select></label>
              <NumberField label="Panel power" suffix="W" value={draft.panelWatts} step={5} min={100} max={1000} onChange={(v) => update("panelWatts", v)} />
              <NumberField label="Solar to inverter ratio (DC/AC)" value={draft.dcAcRatio} step={0.05} min={0.8} max={2} onChange={(v) => update("dcAcRatio", v)} />
              <NumberField label="Lowest site temperature" suffix="°C" value={draft.minimumAmbientC} min={-20} max={40} onChange={(v) => update("minimumAmbientC", v)} />
              <label><span className="field-name">How cables are run</span><select value={draft.installationMethod} onChange={(e) => update("installationMethod", e.target.value as PlanDraft["installationMethod"])}><option value="free-air">Free air</option><option value="conduit">Conduit</option><option value="bundled">Bundled</option></select></label>
              <NumberField label="Temperature around the cables" suffix="°C" value={draft.cableAmbientC} min={-20} max={70} onChange={(v) => update("cableAmbientC", v)} />
            </div>
          </details>

          <details className="engineering-details" style={{ marginTop: 8 }}>
            <summary>Cost and return assumptions</summary>
            <div className="ws-form" style={{ padding: 16, maxWidth: "none" }}>
              <Toggle label="Use catalog budget rates" checked={draft.autoCost} onChange={(v) => update("autoCost", v)} />
              {(!draft.autoCost || draft.countryCode !== "KE") && (
                <>
                  <NumberField label="Total system cost" suffix={market.currency} value={draft.capexMajor} step={1000} onChange={(v) => update("capexMajor", v)} />
                  <NumberField label="Yearly maintenance cost" suffix={market.currency} value={draft.omPerYearMajor} step={100} onChange={(v) => update("omPerYearMajor", v)} />
                </>
              )}
              <NumberField label="Battery replacement year" suffix="year" value={draft.batteryReplacementYear} min={0} max={40} onChange={(v) => update("batteryReplacementYear", Math.round(v))} />
              <NumberField label="Battery replacement cost" suffix={market.currency} value={draft.batteryReplacementCostMajor} step={1000} onChange={(v) => update("batteryReplacementCostMajor", v)} />
              <NumberField label="Yearly maintenance price increase" suffix="%/year" value={draft.omEscalationPct} max={30} step={0.5} onChange={(v) => update("omEscalationPct", v)} />
            </div>
          </details>

          <details className="engineering-details" style={{ marginTop: 8 }}>
            <summary>Financing</summary>
            <div className="ws-form" style={{ padding: 16, maxWidth: "none" }}>
              <NumberField label="Loan share" suffix="%" value={draft.debtFractionPct} max={100} step={5} onChange={(v) => update("debtFractionPct", v)} hint="Percentage of capital cost financed by debt. Set to 0 for fully equity-funded." />
              <NumberField label="Yearly interest rate" suffix="%/year" value={draft.loanInterestRatePct} max={50} step={0.5} onChange={(v) => update("loanInterestRatePct", v)} />
              <NumberField label="Loan term" suffix="years" value={draft.loanTermYears} min={1} max={30} onChange={(v) => update("loanTermYears", Math.round(v))} />
              <NumberField label="Discount rate" suffix="%" value={draft.discountRatePct} max={50} step={0.5} onChange={(v) => update("discountRatePct", v)} />
              <NumberField label="Years to analyse" suffix="years" value={draft.analysisYears} min={1} max={40} onChange={(v) => update("analysisYears", Math.round(v))} />
              <NumberField label="Yearly electricity price increase" suffix="%/year" value={draft.escalationPct} max={30} step={0.5} onChange={(v) => update("escalationPct", v)} />
            </div>
          </details>

          <details className="engineering-details" style={{ marginTop: 8 }}>
            <summary>Generator backup</summary>
            <div className="ws-form" style={{ padding: 16, maxWidth: "none" }}>
              <Toggle label="Generator available" checked={draft.hasGenerator} onChange={(v) => {
                update("hasGenerator", v);
                // Start Kenyan plans from the current EPRA diesel price rather than zero.
                if (v && draft.countryCode === "KE" && draft.fuelPricePerLMajor === 0) update("fuelPricePerLMajor", latestFuelPrices().dieselMinor / 100);
              }} />
              {draft.hasGenerator && (
                <>
                  <NumberField label="Generator Capacity" suffix="kW" value={draft.generatorKw} step={0.5} onChange={(v) => update("generatorKw", v)} />
                  <NumberField label="Fuel Price" suffix={`${market.currency}/litre`} value={draft.fuelPricePerLMajor} step={1} onChange={(v) => update("fuelPricePerLMajor", v)} hint={draft.countryCode === "KE" ? `EPRA Nairobi diesel from ${latestFuelPrices().effectiveFrom}: KES ${(latestFuelPrices().dieselMinor / 100).toFixed(2)} per litre` : undefined} />
                </>
              )}
            </div>
          </details>
        </div>
      </div>

      {/* Column C: Results */}
      <div className="calc-col calc-col-results" hidden={step !== 2}>
        <div className="calc-col-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="calc-col-num">3</span>
            <h2 id="assessment-step-2" tabIndex={-1}>Review and calculate</h2>
          </div>
          <span style={{ textAlign: "right" }}>Estimates, not a final quote</span>
        </div>
        <div className="calc-actions">
            <SaveScenarioForm
              disabled={!equipmentCatalog.ready}
              tariffPreset={tariffEvidencePreset(draft, regionalTariffs ?? [])}
              sites={sites}
              draft={draft}
              scenarioId={scenarioId}
              name={assessmentName}
              onNameChange={(name) => { setNameEdited(true); setAssessmentName(name); }}
              siteId={selectedSiteId}
              draftKey={draftKey}
              onPublishingChange={setPublishing}
              defaultEffectiveFrom={draft.countryCode === "KE" ? surchargesEffectiveFrom : undefined}
              estimate={step === 2 && equipmentCatalog.ready ? (
                <section className="assessment-estimate" aria-labelledby="assessment-estimate-title">
                  <h3 id="assessment-estimate-title">Your estimate</h3>
                  <PreviewPanel draft={draft} catalog={catalog} />
                </section>
              ) : null}
            />
            <button
              type="button"
              className="text-link"
              onClick={() => {
                try {
                  const now = Date.now();
                  window.sessionStorage.setItem(
                    SIMULATION_SESSION_STORAGE_KEY,
                    serializeSimulationSession(draft, now, 1),
                  );
                  window.open(`/workspace/simulate?country=${encodeURIComponent(draft.countryCode)}`, "_blank");
                } catch (err) {
                  console.error(err);
                }
              }}
            >
              Try a change without saving (opens a new tab)
            </button>
          </div>
      </div>
    </div>
    {step === 1 && topLevelSizing && (
      <details className="full-width-engineering-report engineering-details">
        <summary>See equipment and calculation details</summary>
        <BomDetails sizing={topLevelSizing} />
      </details>
    )}
    <div className="assessment-step-actions">
      {step > 0 && <button type="button" className="secondary-button" onClick={() => goToStep(step - 1)}>Back</button>}
      {step < 2 && <button type="button" className="primary-button" onClick={() => goToStep(step + 1)}>{step === 0 ? "Continue to your system" : "Review and calculate"}</button>}
    </div>
    </fieldset>
    </>
  );
}
