"use client";

import dynamic from "next/dynamic";
import { LOAD_SHAPES, type LoadShapeId } from "@/domain/load-profiles";
import { EV_FLEET_PRESETS } from "@/domain/mobility";
import { solarResourceFor } from "@/domain/solar-resource";
import { solarStudySchema } from "@/domain/solar-science";
import {
  APPROVED_REGIONAL_TARIFFS,
  EPRA_KPLC_EMOBILITY_TOU,
  computeAllInRate,
  KPLC_STANDARD_SURCHARGES,
} from "@/domain/tariffs";
import { SecureUploadZone } from "@/features/uploads/components/secure-upload-zone";

const PLAN_KPLC_SCHEDULES = [...APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_EMOBILITY_TOU];
import { marketFor, type PlanDraft } from "@/features/workspace/plan-draft";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { ApplianceLoadBuilder } from "./appliance-load-builder";
import { isFlatSolarOverride, NumberField, RooftopShadingControl, SeasonalSolarEditor, Toggle } from "./assessment-controls";
import { MarketFeedbackPrompt } from "./market-feedback";
import { ProjectDocuments } from "./project-documents";
import { SectionTabs } from "./section-tabs";
import { SolarStudyControls } from "./solar-study-controls";
import type { PlanStepperState } from "./use-plan-stepper";

const TariffInspector = dynamic(() => import("./tariff-inspector").then((m) => m.TariffInspector));
const SolarLookup = dynamic(() => import("./solar-lookup").then((m) => m.SolarLookup));
const MeasuredLoadImport = dynamic(() => import("./measured-load-import").then((m) => m.MeasuredLoadImport));

/** Step 1 of the assessment: power use, prices, location and documents. */
export function PlanInputsStep({ s }: { s: PlanStepperState }) {
  const {
    sites,
    scenarioId,
    approvedTariffs,
    regionalTariffs,
    tariffUpdatedAt,
    surchargesEffectiveFrom,
    tariffSourceUnavailable,
    googleAvailable,
    eeaRestricted,
    orgAssets,
    step,
    draft,
    showEv,
    setShowEv,
    selectedSiteId,
    uploadError,
    setUploadError,
    documentSummary,
    handleUploadSuccess,
    applyDocumentAnalysis,
    market,
    projectCountry,
    update,
    changeMarket,
    changeProject,
  } = s;

  return (
    <div className="calc-col calc-col-inputs" hidden={step !== 0}>
      <div className="calc-col-header">
        <div className="calc-col-title">
          <span className="calc-col-num">1</span>
          <h2 id="assessment-step-0" tabIndex={-1}>Your power needs</h2>
        </div>
        <span className="calc-col-hint">Start with your electricity bill</span>
      </div>

      {sites.length > 0 || (projectCountry && projectCountry !== draft.countryCode) ? (
        <div className="calc-section assessment-project-section">
          {sites.length > 0 ? (
            <label className="assessment-project-field">
              <span className="field-name">Project</span>
              <select
                value={selectedSiteId}
                onChange={(e) => changeProject(e.target.value)}
                disabled={!!scenarioId}
                aria-describedby="assessment-project-hint"
              >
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
              <button type="button" className="link-button" onClick={() => changeMarket(projectCountry)}>
                Use {marketFor(projectCountry).label}
              </button>
            </p>
          ) : null}
        </div>
      ) : null}

      <SectionTabs label="Power needs sections" sections={["Key power needs", "Electricity and tariffs", "Location and sunshine", "Bill and documents"]}>
      {/* Core inputs card: 4-5 key questions visible immediately */}
      <section className="core-power-needs-section" aria-labelledby="core-needs-heading" data-section="0">
        <h3 id="core-needs-heading">Key power requirements</h3>
        <p className="core-power-needs-lead">
          Enter your daily electricity use and target backup. Starting numbers are indicative estimates; update them with figures from your bill or site survey.
        </p>
        <div className="core-power-needs-grid ws-form is-wide">
          <div className="calc-grid-2col">
            <NumberField
              label="Daily electricity use"
              hint="Find the kWh used on your electricity bill and divide by the days in the billing period."
              suffix="kWh/day"
              value={draft.dailyLoadKwh}
              step={1}
              onChange={(v) => update("dailyLoadKwh", v)}
            />
            <NumberField
              label="Electricity price"
              suffix={`${market.currency}/kWh`}
              value={draft.offPeakPriceMajor}
              step={0.5}
              onChange={(v) => update("offPeakPriceMajor", v)}
              blankWhenZero
              placeholder="From your bill"
              hint="The standard price per kWh on your electricity bill."
            />
          </div>
          <div className="calc-grid-2col">
            <NumberField
              label="Highest power needed"
              suffix="kW"
              value={draft.peakLoadKw}
              step={0.5}
              onChange={(v) => update("peakLoadKw", v)}
              hint="Maximum demand when major equipment runs at the same time."
            />
            <NumberField
              label="Power needed during an outage"
              suffix="kW"
              value={draft.essentialLoadKw}
              step={0.5}
              max={draft.peakLoadKw}
              onChange={(v) => update("essentialLoadKw", v)}
              hint="Only the essential circuits that must stay on in a power cut."
            />
          </div>
          <div className="calc-grid-2col">
            <NumberField
              label="How long should backup last?"
              suffix="hours"
              value={draft.backupHours}
              step={0.5}
              max={168}
              onChange={(v) => update("backupHours", v)}
              hint="Hours of essential load support from battery storage."
            />
            {market.countryCode === "KE" && (
              <label>
                <span className="field-name">KPLC tariff preset</span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const chosen = PLAN_KPLC_SCHEDULES.find((item) => item.slug === e.target.value);
                    if (!chosen) return;
                    const windows = chosen.structure.energyWindows;
                    const minMinor = Math.min(...windows.map((w) => w.pricePerKwhMinor));
                    const maxMinor = Math.max(...windows.map((w) => w.pricePerKwhMinor));
                    const peakWin = windows.find((w) => w.pricePerKwhMinor === maxMinor && maxMinor > minMinor);
                    const surcharges = chosen.structure.surcharges ?? KPLC_STANDARD_SURCHARGES;
                    const offPeakMajor = Number((computeAllInRate(minMinor, surcharges) / 100).toFixed(2));
                    const peakMajor = Number((computeAllInRate(maxMinor, surcharges) / 100).toFixed(2));
                    update("offPeakPriceMajor", offPeakMajor);
                    update("peakPriceMajor", peakMajor > offPeakMajor ? peakMajor : 0);
                    if (peakWin) {
                      update("peakStartHour", peakWin.startHour);
                      update("peakEndHour", peakWin.endHour);
                    }
                    update(
                      "demandChargePerKwMajor",
                      chosen.structure.demandChargeMinorPerKwMonth > 0
                        ? chosen.structure.demandChargeMinorPerKwMonth / 100
                        : null,
                    );
                    update("demandChargeUnit", "kVA");
                  }}
                >
                  <option value="">Custom or enter from bill</option>
                  {PLAN_KPLC_SCHEDULES.map((schedule) => {
                    const maxMinor = Math.max(...schedule.structure.energyWindows.map((w) => w.pricePerKwhMinor));
                    const allInMajor = computeAllInRate(maxMinor, schedule.structure.surcharges ?? KPLC_STANDARD_SURCHARGES) / 100;
                    return (
                      <option key={schedule.slug} value={schedule.slug}>
                        {schedule.customerClass} · KES {allInMajor.toFixed(2)}/kWh all-in
                      </option>
                    );
                  })}
                </select>
                <small className="field-hint">Fills in the all-in KPLC rate, TOU peak window, and demand charge.</small>
              </label>
            )}
          </div>
        </div>
      </section>

      <div className="assessment-section-grid">
        <div className="assessment-section-column">
          {/* Section: Tariffs & Grid */}
          <details className="calc-section" data-section="1">
            <summary>More about your electricity use and tariffs</summary>
            <MarketFeedbackPrompt market={market} />
            <div className="calc-section-body">
              <label>
                <span className="field-name">When do you use most electricity?</span>
                <select value={draft.loadShape} onChange={(e) => update("loadShape", e.target.value as LoadShapeId)}>
                  {Object.entries(LOAD_SHAPES).map(([id, item]) => (
                    <option key={id} value={id}>{item.label}</option>
                  ))}
                </select>
                <small className="field-hint">Used unless you upload meter readings.</small>
              </label>
              <ApplianceLoadBuilder
                onApply={(profile) => {
                  update("measuredLoadKwByHour", profile.hourlyKw);
                  update("measuredLoadSource", profile.source);
                  update("dailyLoadKwh", profile.dailyKwh);
                  update("peakLoadKw", profile.peakKw);
                }}
              />
              <MeasuredLoadImport
                onImport={(profile) => {
                  update("measuredLoadKwByHour", profile.hourlyKw);
                  update("measuredLoadSource", profile.source);
                  update("dailyLoadKwh", profile.dailyKwh);
                  update("peakLoadKw", profile.peakKw);
                }}
              />
              {draft.measuredLoadSource ? (
                <p className="report-note">Using load profile from {draft.measuredLoadSource}.</p>
              ) : null}

              <Toggle label="Grid connection available" checked={draft.gridAvailable} onChange={(v) => update("gridAvailable", v)} />
              {draft.gridAvailable && (
                <>
                  <div className="calc-grid-2col">
                    <NumberField
                      label="Peak-hour price"
                      suffix={`${market.currency}/kWh, ${draft.peakStartHour}:00-${draft.peakEndHour}:00`}
                      value={draft.peakPriceMajor}
                      step={0.5}
                      onChange={(v) => update("peakPriceMajor", v)}
                      hint="Leave 0 if you pay one price all day."
                    />
                    <NumberField
                      label="Demand charge"
                      suffix={`${market.currency}/${draft.demandChargeUnit}/mo`}
                      value={draft.demandChargePerKwMajor ?? 0}
                      step={10}
                      onChange={(v) => update("demandChargePerKwMajor", v === 0 ? null : v)}
                      hint={`Only if your bill charges per ${draft.demandChargeUnit} of maximum demand each month. Otherwise leave 0.`}
                    />
                    {draft.demandChargeUnit === "kVA" && draft.demandChargePerKwMajor !== null && (
                      <NumberField
                        label="Power factor"
                        suffix="kW per kVA"
                        value={draft.powerFactor}
                        step={0.01}
                        onChange={(v) => update("powerFactor", Math.min(1, Math.max(0.5, v)))}
                        hint="Converts the site's kW peak to the kVA the utility bills. Use the value on your bill or meter."
                      />
                    )}
                  </div>
                  <div className="calc-grid-2col">
                    <NumberField
                      label="Outage duration"
                      suffix="hours"
                      value={draft.outageDurationHours}
                      max={24}
                      onChange={(v) => update("outageDurationHours", Math.round(v))}
                      hint="Typical power cut length. Leave 0 if power rarely goes off."
                    />
                    {draft.outageDurationHours > 0 ? (
                      <NumberField
                        label="Outage start"
                        suffix="hour of day"
                        value={draft.outageStartHour}
                        max={23}
                        onChange={(v) => update("outageStartHour", Math.round(v))}
                      />
                    ) : null}
                  </div>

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
                          update("demandChargeUnit", "kVA");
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
                      <div className={`approved-tariff-note is-spaced${applied ? " applied" : ""}`}>
                        <strong>{applied ? "Using the reviewed price" : "Reviewed price on record"}</strong>
                        <p>{approved.rateMajor} {market.currency}/kWh &middot; {approved.sourceTitle} &middot; v{approved.version}</p>
                        {!applied && (
                          <button type="button" className="link-button" onClick={() => update("offPeakPriceMajor", approved.rateMajor)}>
                            Use this price
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  <Toggle label="Can sell extra solar to the grid" checked={draft.exportAllowed} onChange={(v) => update("exportAllowed", v)} />
                  {!draft.exportAllowed && (
                    <label>
                      <span className="field-name">Solar array size aims to</span>
                      <select value={draft.pvSizingGoal} onChange={(e) => update("pvSizingGoal", e.target.value as PlanDraft["pvSizingGoal"])}>
                        <option value="daily-energy">Cover the power used while the sun is up</option>
                        <option value="least-waste">Waste as little solar as possible (at most 10%)</option>
                      </select>
                    </label>
                  )}
                  {draft.exportAllowed && (
                    <div className="calc-export-fields is-boxed">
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
                        <NumberField
                          label="Feed-in rate"
                          suffix={`${market.currency}/kWh`}
                          value={draft.exportPricePerKwhMajor ?? 0}
                          step={0.5}
                          onChange={(v) => update("exportPricePerKwhMajor", v === 0 ? null : v)}
                          hint="Compensation per kWh exported."
                        />
                      </div>
                      {draft.exportCapMode === "kw" && (
                        <NumberField
                          label="Export limit"
                          suffix="kW"
                          value={draft.exportCapKw ?? 0}
                          step={0.5}
                          onChange={(v) => update("exportCapKw", v)}
                          hint="Solar surplus above this threshold is curtailed."
                        />
                      )}
                      {draft.exportCapMode === "pct-of-pv" && (
                        <NumberField
                          label="Export limit"
                          suffix="% of PV capacity"
                          value={draft.exportCapPctOfPv ?? 20}
                          step={5}
                          max={100}
                          onChange={(v) => update("exportCapPctOfPv", v)}
                          hint="e.g. 20% reflects rooftop solar policy."
                        />
                      )}
                      <label className="calc-export-netting">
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

        <div className="assessment-section-column">
          {/* Section: Location and sunshine */}
          <details className="calc-section assessment-location-section" data-section="2">
            <summary>Location and sunshine</summary>
            <div className="calc-section-body">
              <p className="field-hint">Sunlight starts with a regional estimate. Review it if you have measurements for this location.</p>
              <SolarStudyControls draft={draft} update={update} />
              <details className="simple-disclosure"><summary>Adjust sunlight estimates</summary><SeasonalSolarEditor draft={draft} update={update} /></details>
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

          {/* Upload card */}
          <details className="calc-section assessment-upload-section" data-section="3">
            <summary>Upload bill or documents</summary>
            <div className="calc-section-body">
              <p className="assessment-upload-text">
                A photo or PDF of your electricity bill helps fill in your answers. Check the details before using them.
              </p>
              <SecureUploadZone 
                onUploadSuccess={() => { setUploadError(null); handleUploadSuccess(); }}
                onUploadError={(e) => setUploadError(e)} 
              />
              <ProjectDocuments assets={orgAssets} onExtracted={applyDocumentAnalysis} />
              {uploadError && (
                <p className="plan-upload-error" role="alert">
                  Error: {uploadError}
                </p>
              )}
              {documentSummary && (
                <div role="status" className="plan-brief">
                  <strong>AI project brief</strong>
                  <p>{documentSummary}</p>
                </div>
              )}
            </div>
          </details>
        </div>
      </div>
      </SectionTabs>
    </div>
  );
}
