"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Joyride, Step } from 'react-joyride';
import { AutoFillButton, type ProjectDocumentExtraction } from "@/features/uploads/components/auto-fill-button";
import { SecureUploadZone } from "@/features/uploads/components/secure-upload-zone";

import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { LOAD_SHAPES, type LoadShapeId } from "@/domain/load-profiles";
import {
  defaultDraft,
  marketFor,
  resolveAutomaticDraft,
  draftToSizingRequest,
  seasonalProfileFor,
  type PlanDraft,
} from "@/features/workspace/plan-draft";
import {
  SIMULATION_SESSION_STORAGE_KEY,
  serializeSimulationSession,
} from "@/features/workspace/simulation-session";
import { MONTH_NAMES, solarResourceFor } from "@/domain/solar-resource";
import type { ApprovedTariffRate } from "@/domain/market-data";
import {
  shadeGridFor,
  shadingLossFrac,
  SHADE_PRESETS,
} from "@/domain/shading";
import { analyzeSizingSensitivityReport, DEFAULT_SIZING_CATALOG, type SizingCatalog } from "@/domain/sizing";
import { TariffInspector } from "./tariff-inspector";
import { EV_FLEET_PRESETS } from "@/domain/mobility";
import { localeForCountry } from "@/lib/format";
import { PreviewPanel } from "./preview-panel";
import { SaveScenarioForm, type SiteOption } from "./save-scenario-form";
import { SolarLookup } from "./solar-lookup";
import { BomDetails } from "./bom-details";
import { MeasuredLoadImport } from "./measured-load-import";
import { MarketFeedbackPrompt } from "./market-feedback";

function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  suffix,
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hint?: string;
}) {
  return (
    <label>
      <span className="field-name">
        {label}
        {suffix ? <small> ({suffix})</small> : null}
      </span>
      <input
        type="number"
        value={Number.isFinite(value) ? value : ""}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const next = e.target.valueAsNumber;
          onChange(Number.isFinite(next) ? next : 0);
        }}
      />
      {hint ? <small className="field-hint">{hint}</small> : null}
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="toggle-field">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function isFlatOverride(draft: PlanDraft): boolean {
  const market = solarResourceFor(draft.countryCode);
  if (!draft.monthlyPeakSunHours) return false;
  return draft.monthlyPeakSunHours.some(
    (value, index) => Math.abs(value - market.monthlyPeakSunHours[index]) > 1e-9,
  );
}

function SeasonalSolarEditor({
  draft,
  update,
}: {
  draft: PlanDraft;
  update: <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => void;
}) {
  const seasonal = seasonalProfileFor(draft);
  const max = Math.max(...seasonal.monthlyPeakSunHours, 0.1);
  const snowMonths = new Set(seasonal.snowMonths);
  const selected = draft.solarMonth - 1;
  return (
    <div className="solar-seasonal">
      <label>
        <span className="field-name">Representative Month</span>
        <select
          value={draft.solarMonth}
          onChange={(e) => update("solarMonth", Number(e.target.value))}
        >
          {MONTH_NAMES.map((name, index) => (
            <option key={name} value={index + 1}>{name}</option>
          ))}
        </select>
        <small className="field-hint">
          The preview simulates this month&apos;s solar resource; the annual
          assessment uses all 12 months.
        </small>
      </label>
      <div
        className="solar-seasonal-strip"
        role="img"
        aria-label={`Seasonal insolation: ${seasonal.monthlyPeakSunHours.map((v, i) => `${MONTH_NAMES[i]} ${v.toFixed(1)}`).join(", ")}`}
      >
        {seasonal.monthlyPeakSunHours.map((value, index) => {
          const isSelected = index === selected;
          const isSnow = snowMonths.has(index + 1);
          return (
            <div
              key={MONTH_NAMES[index]}
              className="solar-seasonal-col"
              title={`${MONTH_NAMES[index]}: ${value.toFixed(1)} kWh/m2/day${isSnow ? " - snow" : ""}`}
            >
              <div
                className="solar-seasonal-bar"
                style={{
                  height: `${Math.max(4, (value / max) * 100)}%`,
                  background: isSelected ? "var(--accent, #2f7d5b)" : isSnow ? "#9db8d2" : "#c9d2cc",
                }}
              />
              <span className="solar-seasonal-value">{value.toFixed(1)}</span>
              <span className="solar-seasonal-month">{MONTH_NAMES[index].slice(0, 3)}</span>
            </div>
          );
        })}
      </div>
      <small className="field-hint">
        Monthly plane-of-array insolation (kWh/m2/day) at {seasonal.tiltDeg} deg tilt.
        {seasonal.snowMonths.length > 0 ? ` Snow derates winter output by ${(seasonal.snowLossFrac * 100).toFixed(0)}%.` : ""}
      </small>
    </div>
  );
}

function RooftopShadingControl({
  draft,
  update,
}: {
  draft: PlanDraft;
  update: <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => void;
}) {
  const shadeGrid = shadeGridFor(draft.shadePreset);
  const lossPct = shadeGrid
    ? Math.round(shadingLossFrac(shadeGrid, seasonalProfileFor(draft).monthlyPeakSunHours) * 100)
    : 0;
  return (
    <label>
      <span className="field-name">Rooftop Shading</span>
      <select
        value={draft.shadePreset}
        onChange={(e) => update("shadePreset", e.target.value as PlanDraft["shadePreset"])}
      >
        {Object.values(SHADE_PRESETS).map((preset) => (
          <option key={preset.id} value={preset.id}>{preset.label}</option>
        ))}
      </select>
      <small className="field-hint">
        {SHADE_PRESETS[draft.shadePreset].description}
        {draft.shadePreset !== "none" ? ` Reduces annual solar yield by approx. ${lossPct}%.` : ""}
      </small>
    </label>
  );
}

function RecommendationCard({ draft, catalog }: { draft: PlanDraft; catalog: SizingCatalog }) {
  let sizing;
  let errorMessage: string | null = null;
  try {
    sizing = resolveAutomaticDraft(draft, catalog).sizing;
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Check the design inputs.";
  }
  if (!sizing) {
    return <p className="auth-error" role="alert">A buildable recommendation is not available: {errorMessage}</p>;
  }
  const battery = sizing.battery.product
    ? `${sizing.battery.modules} x ${sizing.battery.product.model}`
    : "No battery required";
  const { cases: sensitivity, excluded: sensitivityExcluded } =
    analyzeSizingSensitivityReport(draftToSizingRequest(draft), catalog);
  const market = marketFor(draft.countryCode);
  const locale = localeForCountry(draft.countryCode);
  return (
    <section className="sizing-summary" aria-label="Automatic system recommendation">
      <div className="sim-section-head">
        <div>
          <p>Catalog-based recommendation</p>
          <h3>{sizing.architecture} {sizing.phase} system</h3>
        </div>
        <span>{sizing.catalogVersion}</span>
      </div>
      <dl className="sizing-grid">
        <div><dt>Solar</dt><dd>{sizing.pv.panelCount} x {sizing.pv.panel.model}</dd><small>{sizing.pv.actualKwp.toFixed(1)} kWp</small></div>
        <div><dt>Inverter</dt><dd>{sizing.inverter.units} x {sizing.inverter.product.model}</dd><small>{sizing.inverter.acKw.toFixed(1)} kW AC</small></div>
        <div><dt>Battery</dt><dd>{battery}</dd><small>{sizing.battery.usableKwh.toFixed(1)} kWh usable</small></div>
        <div><dt>Backup target</dt><dd>{sizing.battery.backupHoursAtEndOfLife === null ? "Not requested" : `${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} hours`}</dd><small>At end-of-life capacity</small></div>
      </dl>
      {draft.autoCost && sizing.cost.total > 0 ? (
        <p className="sizing-cost">Budget cost: <strong>{sizing.cost.currency} {sizing.cost.total.toLocaleString(locale, { maximumFractionDigits: 0 })}</strong>, incl. VAT</p>
      ) : !draft.autoCost && draft.capexMajor > 0 ? (
        <p className="sizing-cost">Your cost: <strong>{market.currency} {draft.capexMajor.toLocaleString(locale, { maximumFractionDigits: 0 })}</strong></p>
      ) : null}
      <ul className="constraint-list">
        {sizing.constraints.map((c) => <li key={c}>{c}</li>)}
        {sizing.warnings.map((w) => <li key={w} className="sizing-warning">{w}</li>)}
      </ul>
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
    </section>
  );
}

export function PlanStepper({
  sites,
  scenarioId,
  scenarioName,
  initialDraft,
  approvedTariffs,
  googleAvailable = false,
  eeaRestricted = false,
  catalog = DEFAULT_SIZING_CATALOG,
  orgAssets = [],
}: {
  sites: SiteOption[];
  scenarioId?: string;
  scenarioName?: string;
  initialDraft?: PlanDraft | null;
  approvedTariffs?: Record<string, ApprovedTariffRate>;
  googleAvailable?: boolean;
  eeaRestricted?: boolean;
  catalog?: SizingCatalog;
  orgAssets?: any[];
}) {
  const [runTour, setRunTour] = useState(false);
  const [tourKey, setTourKey] = useState(0);
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const key = `stimapulse_tour_seen_${scenarioId || 'new'}`;
      if (!localStorage.getItem(key)) {
        setRunTour(true);
        localStorage.setItem(key, 'true');
      }
    }
  }, [scenarioId]);

  const tourSteps: Step[] = [
    {
      target: '.calc-col-inputs .calc-col-header',
      content: 'Welcome to StimaPulse! Start by configuring the energy load and market rules for your project.',
    },
    {
      target: '.calc-col-equipment .calc-col-header',
      content: 'Next, define your solar array size and equipment. You can auto-size or manually specify your hardware.',
    },
    {
      target: '.calc-col-results .calc-col-header',
      content: 'Finally, watch your financial and energy metrics update in real-time as you tweak the parameters!',
    }
  ];

  const router = useRouter();
  const [draft, setDraft] = useState<PlanDraft>(() => initialDraft ?? defaultDraft());
  const [showEv, setShowEv] = useState(() => (initialDraft?.evChargerCount ?? 0) > 0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [documentSummary, setDocumentSummary] = useState<string | null>(null);

  function update<K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  const handleUploadSuccess = async (blob: { url: string, pathname: string, assetId: string, contentType: string }) => {
    router.refresh();
    if (blob.contentType !== "application/pdf") return;

    try {
      const res = await fetch(`/api/uploads/${blob.assetId}/extract`, { method: "POST" });
      if (res.ok) {
        const data = await res.json() as ProjectDocumentExtraction;
        setDocumentSummary(data.projectSummary ?? null);
        setDraft((d) => {
          const next = { ...d };
          if (data.countryCode) next.countryCode = data.countryCode;
          if (data.energyDemandKwhPerDay) next.dailyLoadKwh = data.energyDemandKwhPerDay;
          if (data.peakLoadKw) next.peakLoadKw = data.peakLoadKw;
          if (data.essentialLoadKw) next.essentialLoadKw = data.essentialLoadKw;
          if (data.backupHours) next.backupHours = data.backupHours;
          if (data.utilityTariffRate) next.offPeakPriceMajor = data.utilityTariffRate;
          if (data.solarTargetCapacityKw) next.pvKwp = data.solarTargetCapacityKw;
          if (data.batteryTargetCapacityKwh) next.batteryKwh = data.batteryTargetCapacityKwh;
          if (data.batteryPowerKw) next.batteryPowerKw = data.batteryPowerKw;
          if (data.inverterCapacityKw) next.inverterAcKw = data.inverterCapacityKw;
          if (data.budget) next.capexMajor = data.budget;
          if (data.evChargerCount) {
            next.evChargerCount = data.evChargerCount;
            setShowEv(true);
          }
          if (data.evChargerPowerKw) next.evChargerPowerKw = data.evChargerPowerKw;
          return next;
        });
      } else {
        setUploadError("Document uploaded, but its contents could not be analyzed automatically.");
      }
    } catch (e) {
      console.error("Auto-extraction failed", e);
      setUploadError("Auto-extraction failed. The document was uploaded successfully, but we couldn't scan it.");
    }
  };

  const market = marketFor(draft.countryCode);
  const inverterBrands = [...new Set(catalog.inverters.map((inv) => inv.brand))].sort();

  let topLevelSizing;
  try {
    topLevelSizing = resolveAutomaticDraft(draft, catalog).sizing;
  } catch {
    // leave undefined
  }

  return (
    <>
      <Joyride 
        key={tourKey}
        steps={tourSteps} 
        run={runTour} 
        continuous={true}
        options={{
          primaryColor: '#0ea5e9',
          showProgress: true,
          buttons: ['skip', 'back', 'primary']
        }}
        onEvent={(data: any) => { 
          if (data.status === 'finished' || data.status === 'skipped') { 
            const key = `stimapulse_tour_seen_${scenarioId || 'new'}`;
            localStorage.setItem(key, 'true'); 
            setRunTour(false); 
          } 
        }}
      />
      <div className="plan-calculator">
      {/* Column A: Inputs */}
      <div className="calc-col calc-col-inputs">
        <div className="calc-col-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="calc-col-num">1</span>
            <h2>Inputs</h2>
          </div>
          <span style={{ textAlign: "right" }}>Site &middot; Load &middot; Grid &middot; Finance</span>
        </div>
        <div style={{ padding: "0 16px 12px" }}>
          <button type="button" className="text-link" onClick={() => { setTourKey(k => k + 1); setRunTour(true); }}>
            ❓ How to use this calculator
          </button>
        </div>
        
        {orgAssets.length > 0 && (
          <div className="calc-section" style={{ background: "var(--soft)", padding: "16px", borderRadius: "12px", border: "1px solid var(--line)" }}>
            <h3 style={{ fontSize: "14px", fontWeight: "600", marginBottom: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
              Project Documents
            </h3>
            <ul style={{ display: "flex", flexDirection: "column", gap: "8px", listStyle: "none", padding: 0, margin: 0 }}>
              {orgAssets.map((asset) => (
                <li key={asset.id} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px", background: "#fff", padding: "12px", borderRadius: "6px", border: "1px solid var(--line)" }}>
                  <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingTop: "4px" }}>
                    <p style={{ margin: 0, fontWeight: 500, fontSize: "13px" }}>{asset.fileName}</p>
                  </div>
                  {asset.contentType === "application/pdf" && (
                    <AutoFillButton 
                      assetId={asset.id} 
                      onExtracted={(data) => {
                        if (data.siteName) {
                          // Note: siteName is managed outside draft, we update what we can in draft
                        }
                        if (data.countryCode) update("countryCode", data.countryCode);
                        if (data.energyDemandKwhPerDay) update("dailyLoadKwh", data.energyDemandKwhPerDay);
                        if (data.utilityTariffRate) update("offPeakPriceMajor", data.utilityTariffRate);
                        if (data.solarTargetCapacityKw) update("pvKwp", data.solarTargetCapacityKw);
                        if (data.batteryTargetCapacityKwh) update("batteryKwh", data.batteryTargetCapacityKwh);
                        if (data.evChargerCount) {
                          update("evChargerCount", data.evChargerCount);
                          setShowEv(true);
                        }
                        if (data.evChargerPowerKw) update("evChargerPowerKw", data.evChargerPowerKw);
                      }} 
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Section: Site & Solar */}
        <details className="calc-section" open>
          <summary>Site &amp; Solar</summary>
          <div className="calc-section-body">
            <label>
              <span className="field-name">Market</span>
              <select
                value={draft.countryCode}
                onChange={(e) => {
                  const next = e.target.value;
                  update("countryCode", next);
                  const seasonal = solarResourceFor(next);
                  update("monthlyPeakSunHours", seasonal.monthlyPeakSunHours);
                  update("monthlyAmbientTempC", seasonal.monthlyAmbientTempC);
                  update("solarSource", null);
                  update("solarDatasetVersion", null);
                  const approved = approvedTariffs?.[next];
                  if (approved && draft.offPeakPriceMajor === 0) {
                    update("offPeakPriceMajor", approved.rateMajor);
                  }
                }}
              >
                {SUPPORTED_MARKETS.map((m) => (
                  <option key={m.countryCode} value={m.countryCode}>
                    {m.label} ({m.currency})
                  </option>
                ))}
              </select>
            </label>
            <SeasonalSolarEditor draft={draft} update={update} />
            <details className="solar-override">
              <summary>Custom or measured solar resource</summary>
              <NumberField
                label="Daily Sun Hours"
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
                }}
              />
              <RooftopShadingControl draft={draft} update={update} />
              <NumberField
                label="Daytime Ambient Temperature"
                suffix="deg C"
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
              {isFlatOverride(draft) && (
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

        {/* Section: Energy Needs */}
        <details className="calc-section" open>
          <summary>Energy Needs</summary>
          <div className="calc-section-body">
            <NumberField label="Daily Consumption" suffix="kWh/day" value={draft.dailyLoadKwh} step={1} onChange={(v) => update("dailyLoadKwh", v)} />
            <NumberField label="Peak Load" suffix="kW" value={draft.peakLoadKw} step={0.5} onChange={(v) => update("peakLoadKw", v)} hint="Maximum simultaneous demand across all connected loads." />
            <NumberField label="Essential Load" suffix="kW" value={draft.essentialLoadKw} step={0.5} max={draft.peakLoadKw} onChange={(v) => update("essentialLoadKw", v)} hint="Critical loads that must remain powered during a grid outage." />
            <NumberField label="Backup Duration" suffix="hours" value={draft.backupHours} step={0.5} max={168} onChange={(v) => update("backupHours", v)} />
            <label>
              <span className="field-name">Load Profile</span>
              <select value={draft.loadShape} onChange={(e) => update("loadShape", e.target.value as LoadShapeId)}>
                {Object.entries(LOAD_SHAPES).map(([id, s]) => (
                  <option key={id} value={id}>{s.label}</option>
                ))}
              </select>
              <small className="field-hint">Template shape applied when no measured demand profile is loaded.</small>
            </label>
            <MeasuredLoadImport onImport={(profile) => {
              update("measuredLoadKwByHour", profile.hourlyKw);
              update("measuredLoadSource", profile.source);
              update("dailyLoadKwh", profile.dailyKwh);
              update("peakLoadKw", profile.peakKw);
            }} />
            {draft.measuredLoadSource ? <p className="report-note">Using measured profile from {draft.measuredLoadSource}.</p> : null}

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
                    <span className="field-name">Fleet Charging Preset</span>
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
                      <option value="">Custom configuration</option>
                      {EV_FLEET_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.chargerCount}x {p.chargerPowerKw} kW)
                        </option>
                      ))}
                    </select>
                    <small className="field-hint">
                      Pre-configured operating profiles for Kenyan boda stages and commercial EV delivery depots.
                    </small>
                  </label>
                  <NumberField label="Number of Chargers" value={draft.evChargerCount} onChange={(v) => update("evChargerCount", Math.round(v))} />
                  <NumberField label="Charger Power" suffix="kW" value={draft.evChargerPowerKw} step={0.5} onChange={(v) => update("evChargerPowerKw", v)} />
                  <NumberField label="Daytime Solar Charging" suffix="kWh/day, 08:00-17:00" value={draft.evDaytimeFlexibleKwh} onChange={(v) => update("evDaytimeFlexibleKwh", v)} hint="Sessions eligible to shift into solar surplus hours." />
                  <NumberField label="Evening Charging" suffix="kWh/day, 18:00-23:00" value={draft.evEveningKwh} onChange={(v) => update("evEveningKwh", v)} hint="Fixed sessions not eligible for solar shifting." />
                </div>
              )}
            </div>
          </div>
        </details>

        {/* Section: Grid & Tariff */}
        <details className="calc-section" open>
          <summary>Grid &amp; Tariff</summary>
          <MarketFeedbackPrompt market={market} />
          <div className="calc-section-body">
            <Toggle label="Grid connection available" checked={draft.gridAvailable} onChange={(v) => update("gridAvailable", v)} />
            {draft.gridAvailable && (
              <>
                <div className="calc-grid-2col">
                  <NumberField label="Grid Energy Rate" suffix={`${market.currency}/kWh`} value={draft.offPeakPriceMajor} step={0.5} onChange={(v) => update("offPeakPriceMajor", v)} hint="From your utility bill." />
                  <NumberField label="Peak Rate" suffix={`${market.currency}/kWh, ${draft.peakStartHour}:00-${draft.peakEndHour}:00`} value={draft.peakPriceMajor} step={0.5} onChange={(v) => update("peakPriceMajor", v)} hint="Set 0 for flat tariff." />
                </div>
                <div className="calc-grid-2col">
                  <NumberField label="Demand Charge" suffix={`${market.currency}/kW/mo`} value={draft.demandChargePerKwMajor ?? 0} step={10} onChange={(v) => update("demandChargePerKwMajor", v === 0 ? null : v)} hint="Monthly peak kW charge." />
                  <NumberField label="Outage Duration" suffix="hours" value={draft.outageDurationHours} max={24} onChange={(v) => update("outageDurationHours", Math.round(v))} hint="Set 0 for uninterrupted grid." />
                </div>
                {draft.outageDurationHours > 0 ? (
                  <NumberField label="Outage Start" suffix="hour of day" value={draft.outageStartHour} max={23} onChange={(v) => update("outageStartHour", Math.round(v))} />
                ) : null}

                {/* Collapsible Regional Tariff Inspector */}
                <details className="calc-tariff-inspector-drawer">
                  <summary className="calc-tariff-inspector-summary">
                    <span>⚡ Regional Tariff Schedules &amp; Bill Verifier</span>
                    <small>Official Time-of-Use, E-Mobility, Commercial schedules and utility bill calculations</small>
                  </summary>
                  <div className="calc-tariff-inspector-body">
                    <TariffInspector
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
                      <strong>{applied ? "Using approved rate" : "Approved tariff on record"}</strong>
                      <p>{approved.rateMajor} {market.currency}/kWh &middot; {approved.sourceTitle} &middot; v{approved.version}</p>
                      {!applied && (
                        <button type="button" className="link-button" onClick={() => update("offPeakPriceMajor", approved.rateMajor)}>Apply this rate</button>
                      )}
                    </div>
                  );
                })()}

                <Toggle label="Export to grid permitted" checked={draft.exportAllowed} onChange={(v) => update("exportAllowed", v)} />
                {draft.exportAllowed && (
                  <div className="calc-export-fields" style={{ padding: "10px 12px", background: "#f8faf6", borderRadius: "8px", border: "1px solid #dbe3d6", marginTop: "4px" }}>
                    <div className="calc-grid-2col">
                      <label>
                        <span className="field-name">Export Limit</span>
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
                      <NumberField label="Feed-in Rate" suffix={`${market.currency}/kWh`} value={draft.exportPricePerKwhMajor ?? 0} step={0.5} onChange={(v) => update("exportPricePerKwhMajor", v === 0 ? null : v)} hint="Compensation per kWh exported." />
                    </div>
                    {draft.exportCapMode === "kw" && (
                      <NumberField label="Export Limit" suffix="kW" value={draft.exportCapKw ?? 0} step={0.5} onChange={(v) => update("exportCapKw", v)} hint="Solar surplus above this threshold is curtailed." />
                    )}
                    {draft.exportCapMode === "pct-of-pv" && (
                      <NumberField label="Export Limit" suffix="% of PV capacity" value={draft.exportCapPctOfPv ?? 20} step={5} max={100} onChange={(v) => update("exportCapPctOfPv", v)} hint="e.g. 20% reflects rooftop solar policy." />
                    )}
                    <label style={{ marginTop: "6px" }}>
                      <span className="field-name">Export Settlement</span>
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

        {/* Section: Financing */}
        <details className="calc-section">
          <summary>Financing</summary>
          <div className="calc-section-body">
            <NumberField label="Loan Portion" suffix="%" value={draft.debtFractionPct} max={100} step={5} onChange={(v) => update("debtFractionPct", v)} hint="Percentage of capital cost financed by debt. Set to 0 for fully equity-funded." />
            <NumberField label="Annual Interest Rate" suffix="%/year" value={draft.loanInterestRatePct} max={50} step={0.5} onChange={(v) => update("loanInterestRatePct", v)} />
            <NumberField label="Loan Term" suffix="years" value={draft.loanTermYears} min={1} max={30} onChange={(v) => update("loanTermYears", Math.round(v))} />
            <NumberField label="Discount Rate" suffix="%" value={draft.discountRatePct} max={50} step={0.5} onChange={(v) => update("discountRatePct", v)} />
            <NumberField label="Analysis Period" suffix="years" value={draft.analysisYears} min={1} max={40} onChange={(v) => update("analysisYears", Math.round(v))} />
            <NumberField label="Annual Tariff Escalation" suffix="%/year" value={draft.escalationPct} max={30} step={0.5} onChange={(v) => update("escalationPct", v)} />
          </div>
        </details>

        <div className="calc-section" style={{ borderTop: "1px solid var(--line)", padding: "16px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: "600", marginBottom: "12px" }}>Upload Project Documents</h3>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", marginBottom: "12px" }}>
            Upload new RFQs or structural plans. PDFs are analyzed automatically to build a project brief and fill supported inputs.
          </p>
          <SecureUploadZone 
            onUploadSuccess={(blob) => { setUploadError(null); handleUploadSuccess(blob); }} 
            onUploadError={(e) => setUploadError(e)} 
          />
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
      </div>

      {/* Column B: Equipment */}
      <div className="calc-col calc-col-equipment">
        <div className="calc-col-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="calc-col-num">2</span>
            <h2>Equipment</h2>
          </div>
          <span style={{ textAlign: "right" }}>Auto-sized recommendation</span>
        </div>
        <div className="calc-section-body">
          <Toggle label="Auto-size a compatible system" checked={draft.autoSize} onChange={(v) => update("autoSize", v)} />
          {!draft.autoSize && (
            <div className="ws-form" style={{ marginTop: 8 }}>
              
              <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', marginBottom: '8px', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '150px' }}>
                  <NumberField label="Solar Array" suffix="kWp DC" value={draft.pvKwp} step={0.5} onChange={(v) => update("pvKwp", v)} />
                </div>
                <div style={{ paddingBottom: '12px', color: '#666', fontWeight: 500 }}>OR</div>
                <div style={{ flex: 1, minWidth: '150px' }}>
                  <label>
                    <span className="field-name">Calc from Roof Space <small>(sqm)</small></span>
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
              <NumberField label="Battery Capacity" suffix="usable kWh" value={draft.batteryKwh} step={0.5} onChange={(v) => update("batteryKwh", v)} />
              <NumberField label="Battery Power" suffix="kW" value={draft.batteryPowerKw} step={0.5} onChange={(v) => update("batteryPowerKw", v)} />
              <NumberField label="Battery Reserve" suffix="%" value={draft.reservePct} max={80} onChange={(v) => update("reservePct", v)} />
            </div>
          )}
          <RecommendationCard draft={draft} catalog={catalog} />

          <details className="engineering-details" style={{ marginTop: 8 }}>
            <summary>Engineering options</summary>
            <div className="ws-form" style={{ padding: 16, maxWidth: "none" }}>
              <label><span className="field-name">Architecture</span><select value={draft.architecture} onChange={(e) => update("architecture", e.target.value as PlanDraft["architecture"])}><option value="auto">Automatic</option><option value="hybrid">Hybrid</option><option value="grid-tied">Grid-tied</option><option value="off-grid">Off-grid</option></select></label>
              <label><span className="field-name">Phase</span><select value={draft.phase} onChange={(e) => update("phase", e.target.value as PlanDraft["phase"])}><option value="auto">Automatic</option><option value="1P">Single phase</option><option value="3P">Three phase</option></select></label>
              <label><span className="field-name">Inverter Brand</span><select value={draft.preferredBrand} onChange={(e) => update("preferredBrand", e.target.value)}><option value="auto">Best catalog match</option>{inverterBrands.map((brand) => <option key={brand} value={brand}>{brand}</option>)}</select></label>
              <NumberField label="Panel Power" suffix="W" value={draft.panelWatts} step={5} min={100} max={1000} onChange={(v) => update("panelWatts", v)} />
              <NumberField label="DC/AC Ratio" value={draft.dcAcRatio} step={0.05} min={0.8} max={2} onChange={(v) => update("dcAcRatio", v)} />
              <NumberField label="Min. Site Temperature" suffix="deg C" value={draft.minimumAmbientC} min={-20} max={40} onChange={(v) => update("minimumAmbientC", v)} />
              <label><span className="field-name">Cable Installation Method</span><select value={draft.installationMethod} onChange={(e) => update("installationMethod", e.target.value as PlanDraft["installationMethod"])}><option value="free-air">Free air</option><option value="conduit">Conduit</option><option value="bundled">Bundled</option></select></label>
              <NumberField label="Cable Ambient Temperature" suffix="deg C" value={draft.cableAmbientC} min={-20} max={70} onChange={(v) => update("cableAmbientC", v)} />
            </div>
          </details>

          <details className="engineering-details" style={{ marginTop: 8 }}>
            <summary>Cost &amp; return assumptions</summary>
            <div className="ws-form" style={{ padding: 16, maxWidth: "none" }}>
              <Toggle label="Use catalog budget rates" checked={draft.autoCost} onChange={(v) => update("autoCost", v)} />
              {(!draft.autoCost || draft.countryCode !== "KE") && (
                <>
                  <NumberField label="Total System Cost" suffix={market.currency} value={draft.capexMajor} step={1000} onChange={(v) => update("capexMajor", v)} />
                  <NumberField label="Annual O&M Cost" suffix={market.currency} value={draft.omPerYearMajor} step={100} onChange={(v) => update("omPerYearMajor", v)} />
                </>
              )}
              <NumberField label="Battery Replacement Year" suffix="year" value={draft.batteryReplacementYear} min={0} max={40} onChange={(v) => update("batteryReplacementYear", Math.round(v))} />
              <NumberField label="Battery Replacement Cost" suffix={market.currency} value={draft.batteryReplacementCostMajor} step={1000} onChange={(v) => update("batteryReplacementCostMajor", v)} />
              <NumberField label="O&M Escalation" suffix="%/year" value={draft.omEscalationPct} max={30} step={0.5} onChange={(v) => update("omEscalationPct", v)} />
            </div>
          </details>

          <details className="engineering-details" style={{ marginTop: 8 }}>
            <summary>Generator backup</summary>
            <div className="ws-form" style={{ padding: 16, maxWidth: "none" }}>
              <Toggle label="Generator available" checked={draft.hasGenerator} onChange={(v) => update("hasGenerator", v)} />
              {draft.hasGenerator && (
                <>
                  <NumberField label="Generator Capacity" suffix="kW" value={draft.generatorKw} step={0.5} onChange={(v) => update("generatorKw", v)} />
                  <NumberField label="Fuel Price" suffix={`${market.currency}/litre`} value={draft.fuelPricePerLMajor} step={1} onChange={(v) => update("fuelPricePerLMajor", v)} />
                </>
              )}
            </div>
          </details>
        </div>
      </div>

      {/* Column C: Results */}
      <div className="calc-col calc-col-results">
        <div className="calc-col-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="calc-col-num">3</span>
            <h2>Results</h2>
          </div>
          <span style={{ textAlign: "right" }}>Real-time preview</span>
        </div>
        <PreviewPanel draft={draft} />
        <div className="calc-actions">
            <button
              type="button"
              className="primary-button"
              style={{ width: "100%" }}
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
              Open Simulation Lab
            </button>
            <SaveScenarioForm
              sites={sites}
              draft={draft}
              scenarioId={scenarioId}
              initialName={scenarioName}
            />
          </div>
      </div>
    </div>
    {topLevelSizing && (
      <div className="full-width-engineering-report" style={{ marginTop: "32px", padding: "32px", background: "#fff", borderTop: "1px solid var(--line)" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 700, marginBottom: "24px", color: "var(--ink)" }}>Detailed Engineering Report &amp; Bill of Materials</h2>
        <BomDetails sizing={topLevelSizing} />
      </div>
    )}
    </>
  );
}
