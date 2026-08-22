"use client";

import { useState } from "react";
import { PLAN_STEPS } from "@/features/workspace/plan-steps";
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
import { analyzeSizingSensitivity, DEFAULT_SIZING_CATALOG, type SizingCatalog } from "@/domain/sizing";
import { localeForCountry } from "@/lib/format";
import { PreviewPanel } from "./preview-panel";
import { SaveScenarioForm, type SiteOption } from "./save-scenario-form";
import { SolarLookup } from "./solar-lookup";
import { BomDetails } from "./bom-details";
import { MeasuredLoadImport } from "./measured-load-import";

/**
 * Guided plan with a live deterministic preview. Draft state is local to
 * the session - saving as a scenario arrives with the persistence
 * milestone and says so honestly on the final step.
 */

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
      {label}
      {suffix ? <small className="field-suffix"> ({suffix})</small> : null}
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
  const sensitivity = analyzeSizingSensitivity(draftToSizingRequest(draft), catalog);
  const market = marketFor(draft.countryCode);
  const locale = localeForCountry(draft.countryCode);
  return (
      <section className="sizing-summary" aria-label="Automatic system recommendation">
        <div className="sim-section-head">
          <div>
            <p>Workbook-based recommendation</p>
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
          <p className="sizing-cost">Budgetary installed cost: <strong>{sizing.cost.currency} {sizing.cost.total.toLocaleString(locale, { maximumFractionDigits: 0 })}</strong>, including VAT.</p>
        ) : !draft.autoCost && draft.capexMajor > 0 ? (
          <p className="sizing-cost">Installed cost (your estimate): <strong>{market.currency} {draft.capexMajor.toLocaleString(locale, { maximumFractionDigits: 0 })}</strong></p>
        ) : null}
        <ul className="constraint-list">
          {sizing.constraints.map((constraint) => <li key={constraint}>{constraint}</li>)}
          {sizing.warnings.map((warning) => <li key={warning} className="sizing-warning">{warning}</li>)}
        </ul>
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

        <details className="engineering-details">
          <summary>Compare design sensitivities</summary>
          <div className="compare-table-wrap">
            <table className="report-table">
              <thead><tr><th>Case</th><th>PV</th><th>Inverter</th><th>Battery</th><th>CapEx</th><th>Checks</th></tr></thead>
              <tbody>{sensitivity.map((item) => <tr key={item.id}><td>{item.label}</td><td>{item.pvKwp.toFixed(1)} kWp</td><td>{item.inverterAcKw.toFixed(1)} kW</td><td>{item.batteryUsableKwh.toFixed(1)} kWh</td><td>{item.currency} {item.capex.toLocaleString("en")}</td><td>{item.warningCount === 0 ? "Clear" : `${item.warningCount} review`}</td></tr>)}</tbody>
            </table>
          </div>
        </details>

        <details className="engineering-details" style={{ marginTop: "16px" }}>
          <summary>View Itemized Bill of Materials (BOM) &amp; Cable Schedule</summary>
          <div style={{ padding: "16px" }}>
            <BomDetails sizing={sizing} />
          </div>
        </details>
      </section>
  );
}

/** True when the draft carries a flat override instead of the market profile. */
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
        Representative day month
        <select
          value={draft.solarMonth}
          onChange={(e) => update("solarMonth", Number(e.target.value))}
        >
          {MONTH_NAMES.map((name, index) => (
            <option key={name} value={index + 1}>
              {name}
            </option>
          ))}
        </select>
        <small className="field-hint">
          The day-by-day preview simulates this month&apos;s sun hours; the
          annual assessment always uses all 12 months of the seasonal
          profile.
        </small>
      </label>
      <div
        className="solar-seasonal-strip"
        role="img"
        aria-label={`Seasonal plane-of-array insolation: ${seasonal.monthlyPeakSunHours
          .map((v, i) => `${MONTH_NAMES[i]} ${v.toFixed(1)} kWh/m²/day`)
          .join(", ")}`}
      >
        {seasonal.monthlyPeakSunHours.map((value, index) => {
          const isSelected = index === selected;
          const isSnow = snowMonths.has(index + 1);
          return (
            <div
              key={MONTH_NAMES[index]}
              className="solar-seasonal-col"
              title={`${MONTH_NAMES[index]}: ${value.toFixed(1)} kWh/m²/day${isSnow ? " · snow derate applies" : ""}`}
            >
              <div
                className="solar-seasonal-bar"
                style={{
                  height: `${Math.max(4, (value / max) * 100)}%`,
                  background: isSelected
                    ? "var(--accent, #2f7d5b)"
                    : isSnow
                      ? "#9db8d2"
                      : "#c9d2cc",
                }}
              />
              <span className="solar-seasonal-value">{value.toFixed(1)}</span>
              <span className="solar-seasonal-month">{MONTH_NAMES[index].slice(0, 3)}</span>
            </div>
          );
        })}
      </div>
      <small className="field-hint">
        Monthly plane-of-array insolation (kWh/m²/day) at {seasonal.tiltDeg}°
        tilt, from the {marketFor(draft.countryCode).label} solar resource.
        {seasonal.snowMonths.length > 0
          ? ` Snow cover derates winter output by ${(seasonal.snowLossFrac * 100).toFixed(0)}%.`
          : ""}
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
    ? Math.round(
        shadingLossFrac(shadeGrid, seasonalProfileFor(draft).monthlyPeakSunHours) *
          100,
      )
    : 0;
  return (
    <label>
      Rooftop shading
      <select
        value={draft.shadePreset}
        onChange={(e) =>
          update("shadePreset", e.target.value as PlanDraft["shadePreset"])
        }
      >
        {Object.values(SHADE_PRESETS).map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.label}
          </option>
        ))}
      </select>
      <small className="field-hint">
        {SHADE_PRESETS[draft.shadePreset].description}
        {draft.shadePreset !== "none"
          ? ` Shading reduces annual solar potential by about ${lossPct}%.`
          : ""}
      </small>
    </label>
  );
}

function StepFields({
  slug,
  draft,
  update,
  googleAvailable,
  eeaRestricted,
  approvedTariffs,
  catalog,
}: {
  slug: string;
  draft: PlanDraft;
  update: <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => void;
  googleAvailable: boolean;
  eeaRestricted: boolean;
  approvedTariffs?: Record<string, ApprovedTariffRate>;
  catalog: SizingCatalog;
}) {
  const market = marketFor(draft.countryCode);
  const inverterBrands = [...new Set(catalog.inverters.map((inv) => inv.brand))].sort();
  switch (slug) {
    case "site":
      return (
        <div className="ws-form">
          <label>
            Market
            <select
              value={draft.countryCode}
              onChange={(e) => {
                const next = e.target.value;
                update("countryCode", next);
                // A market change resets the seasonal profile to that market's
                // reviewed resource data (the data rows, not a UI invention).
                const seasonal = solarResourceFor(next);
                update("monthlyPeakSunHours", seasonal.monthlyPeakSunHours);
                update("monthlyAmbientTempC", seasonal.monthlyAmbientTempC);
                update("solarSource", null);
                update("solarDatasetVersion", null);
                // A new market's approved tariff record becomes the rate
                // default - but only while the user hasn't set a price yet.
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
            <summary>Measured or custom solar resource</summary>
            <NumberField
              label="Custom daily sun hours"
              suffix="kWh/m²/day"
              value={draft.peakSunHours}
              step={0.1}
              max={14}
              onChange={(v) => {
                update("peakSunHours", v);
                // A custom value applies to every month (flat profile).
                update("monthlyPeakSunHours", new Array(12).fill(v));
                update("monthlyAmbientTempC", new Array(12).fill(draft.ambientTempC));
                update("solarSource", "user-input");
                update("solarDatasetVersion", null);
              }}
              hint="Applies the same value all year; the market seasonal profile is otherwise used."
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
              label="Custom daytime ambient temperature"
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
                Use the {marketFor(draft.countryCode).label} seasonal profile instead
              </button>
            )}
          </details>
        </div>
      );
    case "demand":
      return (
        <div className="ws-form">
          <NumberField
            label="Daily consumption"
            suffix="kWh/day"
            value={draft.dailyLoadKwh}
            step={1}
            onChange={(v) => update("dailyLoadKwh", v)}
          />
          <NumberField label="Peak running load" suffix="kW" value={draft.peakLoadKw} step={0.5} onChange={(v) => update("peakLoadKw", v)} hint="The most equipment you expect to run at the same time." />
          <NumberField label="Essential load during an outage" suffix="kW" value={draft.essentialLoadKw} step={0.5} max={draft.peakLoadKw} onChange={(v) => update("essentialLoadKw", v)} />
          <NumberField label="Backup required" suffix="hours" value={draft.backupHours} step={0.5} max={168} onChange={(v) => update("backupHours", v)} />
          <label>
            Load shape
            <select
              value={draft.loadShape}
              onChange={(e) => update("loadShape", e.target.value as LoadShapeId)}
            >
              {Object.entries(LOAD_SHAPES).map(([id, s]) => (
                <option key={id} value={id}>
                  {s.label}
                </option>
              ))}
            </select>
            <small className="field-hint">
              Template shape - measured profiles replace this when you have data.
            </small>
          </label>
          <MeasuredLoadImport onImport={(profile) => {
            update("measuredLoadKwByHour", profile.hourlyKw);
            update("measuredLoadSource", profile.source);
            update("dailyLoadKwh", profile.dailyKwh);
            update("peakLoadKw", profile.peakKw);
          }} />
          {draft.measuredLoadSource ? <p className="report-note">Using measured profile from {draft.measuredLoadSource}. Change the file to replace it.</p> : null}
          <details style={{ gridColumn: "1 / -1" }}>
            <summary className="field-hint" style={{ cursor: "pointer" }}>Reference ranges for common business types</summary>
            <table className="report-table" style={{ marginTop: "8px", fontSize: "0.85em", width: "100%" }}>
              <thead>
                <tr><th>Business type</th><th>Daily use (kWh)</th><th>Peak load (kW)</th></tr>
              </thead>
              <tbody>
                <tr><td>Small office (5 to 10 staff)</td><td>10 to 25</td><td>3 to 8</td></tr>
                <tr><td>Restaurant or café</td><td>30 to 80</td><td>10 to 25</td></tr>
                <tr><td>Clinic or health post</td><td>15 to 40</td><td>5 to 15</td></tr>
                <tr><td>School (day use)</td><td>20 to 80</td><td>10 to 30</td></tr>
                <tr><td>Petrol station</td><td>50 to 150</td><td>15 to 40</td></tr>
                <tr><td>Mid-size hotel (20 to 50 rooms)</td><td>100 to 300</td><td>30 to 80</td></tr>
                <tr><td>Cold storage (small)</td><td>80 to 200</td><td>20 to 60</td></tr>
              </tbody>
            </table>
            <p style={{ fontSize: "0.8em", marginTop: "4px", color: "var(--text-muted, #6b7280)" }}>Indicative ranges only. Use an actual bill or meter reading where possible.</p>
          </details>
        </div>
      );
    case "grid-tariff":
      return (
        <div className="ws-form">
          <Toggle
            label="Grid connection available"
            checked={draft.gridAvailable}
            onChange={(v) => update("gridAvailable", v)}
          />
          {draft.gridAvailable && (
            <>
              <Toggle
                label="Export to grid allowed"
                checked={draft.exportAllowed}
                onChange={(v) => update("exportAllowed", v)}
              />
              {draft.exportAllowed && (
                <>
                  <label>
                    Export cap
                    <select
                      value={draft.exportCapMode}
                      onChange={(e) => {
                        const mode = e.target.value as PlanDraft["exportCapMode"];
                        update("exportCapMode", mode);
                        if (mode === "kw" && draft.exportCapKw === null) {
                          update("exportCapKw", 1);
                        }
                        if (mode === "pct-of-pv" && draft.exportCapPctOfPv === null) {
                          update("exportCapPctOfPv", 20);
                        }
                      }}
                    >
                      <option value="none">No export limit</option>
                      <option value="kw">Fixed kW cap</option>
                      <option value="pct-of-pv">% of PV capacity</option>
                    </select>
                  </label>
                  {draft.exportCapMode === "kw" && (
                    <NumberField
                      label="Export cap"
                      suffix="kW"
                      value={draft.exportCapKw ?? 0}
                      step={0.5}
                      onChange={(v) => update("exportCapKw", v)}
                      hint="The utility meter allows this much power out; surplus above it is curtailed."
                    />
                  )}
                  {draft.exportCapMode === "pct-of-pv" && (
                    <NumberField
                      label="Export cap"
                      suffix="% of PV capacity"
                      value={draft.exportCapPctOfPv ?? 20}
                      step={5}
                      max={100}
                      onChange={(v) => update("exportCapPctOfPv", v)}
                      hint="e.g. 20% matches Vietnam&apos;s rooftop rule - export limited to 20% of installed capacity."
                    />
                  )}
                  <NumberField
                    label="Export price (optional)"
                    suffix={`${market.currency}/kWh`}
                    value={draft.exportPricePerKwhMajor ?? 0}
                    step={0.5}
                    onChange={(v) => update("exportPricePerKwhMajor", v === 0 ? null : v)}
                    hint="Feed-in or net-billing rate per kWh exported; 0 means no compensation."
                  />
                  <label>
                    Export settlement
                    <select
                      value={draft.netting}
                      onChange={(e) =>
                        update("netting", e.target.value as PlanDraft["netting"])
                      }
                    >
                      <option value="feed-in">Feed-in credit (every kWh paid)</option>
                      <option value="net-metering">Net metering (exports offset imports)</option>
                    </select>
                    <small className="field-hint">
                      Feed-in matches EU net billing, Japan FIP, and UK SEG. Net
                      metering matches India and Vietnam rules: exports first
                      offset imports within each time window of the month.
                    </small>
                  </label>
                </>
              )}
              {(() => {
                const approved = approvedTariffs?.[market.countryCode];
                if (!approved) return null;
                const applied = draft.offPeakPriceMajor === approved.rateMajor;
                return (
                  <div className={`approved-tariff-note${applied ? " applied" : ""}`}>
                    <strong>{applied ? "Using the approved market-data rate" : "Approved tariff on record"}</strong>
                    <p>
                      {approved.rateMajor} {market.currency}/kWh · {approved.sourceTitle} · v{approved.version}
                      {applied ? " - prefilled as the energy price default." : " - adopt it as the energy price, or enter your own."}
                    </p>
                    {!applied && (
                      <button type="button" className="link-button" onClick={() => update("offPeakPriceMajor", approved.rateMajor)}>
                        Use this rate
                      </button>
                    )}
                  </div>
                );
              })()}
              {market.tariffIsPartial && !approvedTariffs?.[market.countryCode] && (
                <p className="ws-degraded" style={{gridColumn: "1 / -1"}}>
                  No verified tariff data for {market.label} yet - enter the rate
                  directly from your utility bill.
                </p>
              )}
              <NumberField
                label="Energy price"
                suffix={`${market.currency}/kWh`}
                value={draft.offPeakPriceMajor}
                step={0.5}
                onChange={(v) => update("offPeakPriceMajor", v)}
                hint={approvedTariffs?.[market.countryCode]
                  ? "Prefilled from the approved market-data record; change it to match your bill."
                  : "Enter the rate from your utility bill - no verified default is available for this market."}
              />
              <NumberField
                label="Peak price (optional)"
                suffix={`${market.currency}/kWh, ${draft.peakStartHour}:00-${draft.peakEndHour}:00`}
                value={draft.peakPriceMajor}
                step={0.5}
                onChange={(v) => update("peakPriceMajor", v)}
                hint="Leave 0 for a flat tariff."
              />
              <NumberField
                label="Demand charge (optional)"
                suffix={`${market.currency}/kW per month`}
                value={draft.demandChargePerKwMajor ?? 0}
                step={10}
                onChange={(v) => update("demandChargePerKwMajor", v === 0 ? null : v)}
                hint="Billed on the month&apos;s peak import kW - the main battery value driver for C&amp;I sites (common in India and Southeast Asia)."
              />
              <NumberField label="Typical outage duration" suffix="hours" value={draft.outageDurationHours} max={24} onChange={(v) => update("outageDurationHours", Math.round(v))} hint="Use 0 when outages are not part of the representative day." />
              {draft.outageDurationHours > 0 ? <NumberField label="Outage starts" suffix="hour of day" value={draft.outageStartHour} max={23} onChange={(v) => update("outageStartHour", Math.round(v))} /> : null}
            </>
          )}
        </div>
      );
    case "ev-charging":
      return (
        <div className="ws-form">
          <NumberField
            label="Chargers"
            value={draft.evChargerCount}
            onChange={(v) => update("evChargerCount", Math.round(v))}
          />
          <NumberField
            label="Charger power"
            suffix="kW"
            value={draft.evChargerPowerKw}
            step={0.5}
            onChange={(v) => update("evChargerPowerKw", v)}
          />
          <NumberField
            label="Flexible daytime charging"
            suffix="kWh/day, 08:00-17:00"
            value={draft.evDaytimeFlexibleKwh}
            onChange={(v) => update("evDaytimeFlexibleKwh", v)}
            hint="Sessions that can shift toward solar surplus."
          />
          <NumberField
            label="Evening charging"
            suffix="kWh/day, 18:00-23:00"
            value={draft.evEveningKwh}
            onChange={(v) => update("evEveningKwh", v)}
            hint="Fixed sessions - deliberately not assumed to move into solar hours."
          />
        </div>
      );
    case "system":
      return (
        <div className="system-recommendation-stack">
          <Toggle label="Automatically size a compatible system" checked={draft.autoSize} onChange={(v) => update("autoSize", v)} />
          <RecommendationCard draft={draft} catalog={catalog} />
          {!draft.autoSize ? <div className="ws-form"><NumberField label="Solar array" suffix="kWp DC" value={draft.pvKwp} step={0.5} onChange={(v) => update("pvKwp", v)} /><NumberField label="Inverter" suffix="kW AC" value={draft.inverterAcKw} step={0.5} onChange={(v) => update("inverterAcKw", v)} /><NumberField label="Battery capacity" suffix="usable kWh" value={draft.batteryKwh} step={0.5} onChange={(v) => update("batteryKwh", v)} /><NumberField label="Battery power" suffix="kW" value={draft.batteryPowerKw} step={0.5} onChange={(v) => update("batteryPowerKw", v)} /><NumberField label="Battery reserve" suffix="%" value={draft.reservePct} max={80} onChange={(v) => update("reservePct", v)} /></div> : null}

          <details className="engineering-details"><summary>Engineering options</summary><div className="ws-form">
            <label>Architecture<select value={draft.architecture} onChange={(e) => update("architecture", e.target.value as PlanDraft["architecture"])}><option value="auto">Automatic</option><option value="hybrid">Hybrid</option><option value="grid-tied">Grid-tied</option><option value="off-grid">Off-grid</option></select></label>
            <label>Phase<select value={draft.phase} onChange={(e) => update("phase", e.target.value as PlanDraft["phase"])}><option value="auto">Automatic</option><option value="1P">Single phase</option><option value="3P">Three phase</option></select></label>
            <label>Preferred inverter brand<select value={draft.preferredBrand} onChange={(e) => update("preferredBrand", e.target.value)}><option value="auto">Best catalog match</option>{inverterBrands.map((brand) => <option key={brand} value={brand}>{brand}</option>)}</select></label>
            <NumberField label="Panel power" suffix="W" value={draft.panelWatts} step={5} min={100} max={1000} onChange={(v) => update("panelWatts", v)} /><NumberField label="Solar to inverter ratio" value={draft.dcAcRatio} step={0.05} min={0.8} max={2} onChange={(v) => update("dcAcRatio", v)} /><NumberField label="Minimum site temperature" suffix="C" value={draft.minimumAmbientC} min={-20} max={40} onChange={(v) => update("minimumAmbientC", v)} /><label>Cable installation<select value={draft.installationMethod} onChange={(e) => update("installationMethod", e.target.value as PlanDraft["installationMethod"])}><option value="free-air">Free air</option><option value="conduit">Conduit</option><option value="bundled">Bundled</option></select></label><NumberField label="Cable ambient temperature" suffix="C" value={draft.cableAmbientC} min={-20} max={70} onChange={(v) => update("cableAmbientC", v)} />
          </div></details>

          <details className="engineering-details"><summary>Cost and return assumptions</summary><div className="ws-form">
            <Toggle label="Use workbook-based Kenya budget rates" checked={draft.autoCost} onChange={(v) => update("autoCost", v)} />
            {!draft.autoCost || draft.countryCode !== "KE" ? <><NumberField label="System cost" suffix={market.currency} value={draft.capexMajor} step={1000} onChange={(v) => update("capexMajor", v)} /><NumberField label="O&M per year" suffix={market.currency} value={draft.omPerYearMajor} step={100} onChange={(v) => update("omPerYearMajor", v)} /></> : null}
            <NumberField label="Discount rate" suffix="%" value={draft.discountRatePct} max={50} step={0.5} onChange={(v) => update("discountRatePct", v)} /><NumberField label="Analysis horizon" suffix="years" value={draft.analysisYears} min={1} max={40} onChange={(v) => update("analysisYears", Math.round(v))} /><NumberField label="Tariff escalation" suffix="%/year" value={draft.escalationPct} max={30} step={0.5} onChange={(v) => update("escalationPct", v)} /><NumberField label="O&M escalation" suffix="%/year" value={draft.omEscalationPct} max={30} step={0.5} onChange={(v) => update("omEscalationPct", v)} />
          </div></details>

          <details className="engineering-details"><summary>Generator backup</summary><div className="ws-form"><Toggle label="Backup generator available" checked={draft.hasGenerator} onChange={(v) => update("hasGenerator", v)} />{draft.hasGenerator ? <><NumberField label="Generator size" suffix="kW" value={draft.generatorKw} step={0.5} onChange={(v) => update("generatorKw", v)} /><NumberField label="Fuel price" suffix={`${market.currency}/litre`} value={draft.fuelPricePerLMajor} step={1} onChange={(v) => update("fuelPricePerLMajor", v)} /></> : null}</div></details>
        </div>
      );
    case "simulation":
      return (
        <div className="sim-recommendation">
          <p className="ws-muted" style={{ marginBottom: 20 }}>
            Before saving, you can explore an interactive simulation of this system.
            The Simulation Lab lets you experiment with panel counts, battery sizes, and view hour-by-hour power flows.
          </p>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              try {
                const now = Date.now();
                window.sessionStorage.setItem(
                  SIMULATION_SESSION_STORAGE_KEY,
                  serializeSimulationSession(draft, now, 1)
                );
                window.open("/workspace/simulate", "_blank");
              } catch (err) {
                console.error(err);
              }
            }}
          >
            Open Simulation Lab (New Tab)
          </button>
        </div>
      );
    default:
      return null;
  }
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
}: {
  sites: SiteOption[];
  scenarioId?: string;
  scenarioName?: string;
  initialDraft?: PlanDraft | null;
  approvedTariffs?: Record<string, ApprovedTariffRate>;
  googleAvailable?: boolean;
  eeaRestricted?: boolean;
  catalog?: SizingCatalog;
}) {
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<PlanDraft>(
    () => initialDraft ?? defaultDraft(),
  );
  const step = PLAN_STEPS[index];

  function update<K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  const showPreview = step.slug === "results";

  return (
    <div className="plan-shell-redesign">
      <nav aria-label="Assessment steps" className="plan-stepper-nav">
        <ol className="plan-steps">
          {PLAN_STEPS.map((s, i) => (
            <li key={s.slug}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-current={i === index ? "step" : undefined}
                className={i === index ? "active" : undefined}
              >
                <span>{String(i + 1).padStart(2, "0")}</span> {s.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className="plan-step-panel" aria-live="polite">
        <p className="eyebrow">
          <span /> Step {index + 1} of {PLAN_STEPS.length}
        </p>
        <h2>{step.title}</h2>
        <p className="ws-muted">{step.summary}</p>

        {showPreview ? (
          <PreviewPanel draft={draft} />
        ) : step.slug === "save" ? (
          <SaveScenarioForm
            sites={sites}
            draft={draft}
            scenarioId={scenarioId}
            initialName={scenarioName}
          />
        ) : (
          <StepFields
            slug={step.slug}
            draft={draft}
            update={update}
            googleAvailable={googleAvailable}
            eeaRestricted={eeaRestricted}
            approvedTariffs={approvedTariffs}
            catalog={catalog}
          />
        )}

        <div className="plan-step-nav" style={{ marginTop: '32px', paddingTop: '24px', borderTop: '1px solid var(--line)', display: 'flex', gap: '12px' }}>
          <button
            type="button"
            className="oauth-button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
          >
            ← Back
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => setIndex((i) => Math.min(PLAN_STEPS.length - 1, i + 1))}
            disabled={index === PLAN_STEPS.length - 1}
          >
            Next →
          </button>
        </div>
      </section>

      {!showPreview && step.slug !== "save" && (
        <aside className="plan-sticky-preview">
          <div className="plan-sticky-preview-inner">
            <div className="sim-section-head" style={{ marginBottom: 0 }}>
              <div>
                <p className="eyebrow"><span /> Live calculation</p>
                <h3>Instant preview</h3>
              </div>
            </div>
            <div className="plan-sticky-preview-content">
              <PreviewPanel draft={draft} />
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
