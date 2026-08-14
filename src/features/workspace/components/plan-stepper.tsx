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
  type PlanDraft,
} from "@/features/workspace/plan-draft";
import { analyzeSizingSensitivity } from "@/domain/sizing";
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

function RecommendationCard({ draft }: { draft: PlanDraft }) {
  let sizing;
  let errorMessage: string | null = null;
  try {
    sizing = resolveAutomaticDraft(draft).sizing;
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Check the design inputs.";
  }
  if (!sizing) {
    return <p className="auth-error" role="alert">A buildable recommendation is not available: {errorMessage}</p>;
  }
  const battery = sizing.battery.product
    ? `${sizing.battery.modules} x ${sizing.battery.product.model}`
    : "No battery required";
  const sensitivity = analyzeSizingSensitivity(draftToSizingRequest(draft));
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
        {draft.autoCost && sizing.cost.currency === "KES" ? (
          <p className="sizing-cost">Budgetary installed cost: <strong>{sizing.cost.currency} {sizing.cost.total.toLocaleString("en")}</strong>, including VAT.</p>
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

function StepFields({
  slug,
  draft,
  update,
}: {
  slug: string;
  draft: PlanDraft;
  update: <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => void;
}) {
  const market = marketFor(draft.countryCode);
  switch (slug) {
    case "site":
      return (
        <div className="ws-form">
          <label>
            Market
            <select
              value={draft.countryCode}
              onChange={(e) => update("countryCode", e.target.value)}
            >
              {SUPPORTED_MARKETS.map((m) => (
                <option key={m.countryCode} value={m.countryCode}>
                  {m.label} ({m.currency})
                </option>
              ))}
            </select>
          </label>
          <NumberField
            label="Peak sun hours"
            suffix="kWh/m²/day"
            value={draft.peakSunHours}
            step={0.1}
            max={14}
            onChange={(v) => update("peakSunHours", v)}
            hint="Default 5.5 - adjust for your site's solar resource, or fetch it below."
          />
          <SolarLookup
            onResult={(peakSunHours) => update("peakSunHours", peakSunHours)}
          />
          <NumberField
            label="Daytime ambient temperature"
            suffix="°C"
            value={draft.ambientTempC}
            min={-20}
            max={55}
            onChange={(v) => update("ambientTempC", v)}
          />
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
              <NumberField
                label="Energy price"
                suffix={`${market.currency}/kWh`}
                value={draft.offPeakPriceMajor}
                step={0.5}
                onChange={(v) => update("offPeakPriceMajor", v)}
                hint="From your bill or utility tariff - no default is assumed."
              />
              <NumberField
                label="Peak price (optional)"
                suffix={`${market.currency}/kWh, ${draft.peakStartHour}:00-${draft.peakEndHour}:00`}
                value={draft.peakPriceMajor}
                step={0.5}
                onChange={(v) => update("peakPriceMajor", v)}
                hint="Leave 0 for a flat tariff."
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
          <RecommendationCard draft={draft} />
          {!draft.autoSize ? <div className="ws-form"><NumberField label="Solar array" suffix="kWp DC" value={draft.pvKwp} step={0.5} onChange={(v) => update("pvKwp", v)} /><NumberField label="Inverter" suffix="kW AC" value={draft.inverterAcKw} step={0.5} onChange={(v) => update("inverterAcKw", v)} /><NumberField label="Battery capacity" suffix="usable kWh" value={draft.batteryKwh} step={0.5} onChange={(v) => update("batteryKwh", v)} /><NumberField label="Battery power" suffix="kW" value={draft.batteryPowerKw} step={0.5} onChange={(v) => update("batteryPowerKw", v)} /><NumberField label="Battery reserve" suffix="%" value={draft.reservePct} max={80} onChange={(v) => update("reservePct", v)} /></div> : null}

          <details className="engineering-details"><summary>Engineering options</summary><div className="ws-form">
            <label>Architecture<select value={draft.architecture} onChange={(e) => update("architecture", e.target.value as PlanDraft["architecture"])}><option value="auto">Automatic</option><option value="hybrid">Hybrid</option><option value="grid-tied">Grid-tied</option><option value="off-grid">Off-grid</option></select></label>
            <label>Phase<select value={draft.phase} onChange={(e) => update("phase", e.target.value as PlanDraft["phase"])}><option value="auto">Automatic</option><option value="1P">Single phase</option><option value="3P">Three phase</option></select></label>
            <label>Preferred inverter brand<select value={draft.preferredBrand} onChange={(e) => update("preferredBrand", e.target.value as PlanDraft["preferredBrand"])}><option value="auto">Best catalog match</option><option value="Deye">Deye</option><option value="Solis">Solis</option></select></label>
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
    default:
      return null;
  }
}

export function PlanStepper({
  sites,
  scenarioId,
  scenarioName,
  initialDraft,
}: {
  sites: SiteOption[];
  scenarioId?: string;
  scenarioName?: string;
  initialDraft?: PlanDraft | null;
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
    <div className="plan-shell">
      <nav aria-label="Assessment steps">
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
          <StepFields slug={step.slug} draft={draft} update={update} />
        )}

        <div className="plan-step-nav">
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
    </div>
  );
}
