"use client";

import { useState } from "react";
import { PLAN_STEPS } from "@/features/workspace/plan-steps";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { LOAD_SHAPES, type LoadShapeId } from "@/domain/load-profiles";
import {
  defaultDraft,
  marketFor,
  type PlanDraft,
} from "@/features/workspace/plan-draft";
import { PreviewPanel } from "./preview-panel";
import { SaveScenarioForm, type SiteOption } from "./save-scenario-form";
import { SolarLookup } from "./solar-lookup";

/**
 * Guided plan with a live deterministic preview. Draft state is local to
 * the session — saving as a scenario arrives with the persistence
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
            hint="Default 5.5 — adjust for your site's solar resource, or fetch it below."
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
              Template shape — measured profiles replace this when you have data.
            </small>
          </label>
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
                hint="From your bill or utility tariff — no default is assumed."
              />
              <NumberField
                label="Peak price (optional)"
                suffix={`${market.currency}/kWh, ${draft.peakStartHour}:00–${draft.peakEndHour}:00`}
                value={draft.peakPriceMajor}
                step={0.5}
                onChange={(v) => update("peakPriceMajor", v)}
                hint="Leave 0 for a flat tariff."
              />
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
            suffix="kWh/day, 08:00–17:00"
            value={draft.evDaytimeFlexibleKwh}
            onChange={(v) => update("evDaytimeFlexibleKwh", v)}
            hint="Sessions that can shift toward solar surplus."
          />
          <NumberField
            label="Evening charging"
            suffix="kWh/day, 18:00–23:00"
            value={draft.evEveningKwh}
            onChange={(v) => update("evEveningKwh", v)}
            hint="Fixed sessions — deliberately not assumed to move into solar hours."
          />
        </div>
      );
    case "system":
      return (
        <div className="ws-form">
          <NumberField label="Solar array" suffix="kWp DC" value={draft.pvKwp} step={0.5} onChange={(v) => update("pvKwp", v)} />
          <NumberField label="Inverter" suffix="kW AC" value={draft.inverterAcKw} step={0.5} onChange={(v) => update("inverterAcKw", v)} />
          <NumberField label="Battery capacity" suffix="usable kWh" value={draft.batteryKwh} step={0.5} onChange={(v) => update("batteryKwh", v)} />
          <NumberField label="Battery power" suffix="kW" value={draft.batteryPowerKw} step={0.5} onChange={(v) => update("batteryPowerKw", v)} />
          <NumberField label="Battery reserve" suffix="%" value={draft.reservePct} max={80} onChange={(v) => update("reservePct", v)} hint="Held back for outages." />
          <Toggle label="Backup generator" checked={draft.hasGenerator} onChange={(v) => update("hasGenerator", v)} />
          {draft.hasGenerator && (
            <>
              <NumberField label="Generator size" suffix="kW" value={draft.generatorKw} step={0.5} onChange={(v) => update("generatorKw", v)} />
              <NumberField label="Fuel price" suffix={`${market.currency}/litre`} value={draft.fuelPricePerLMajor} step={1} onChange={(v) => update("fuelPricePerLMajor", v)} />
            </>
          )}
        </div>
      );
    case "financial":
      return (
        <div className="ws-form">
          <NumberField label="System cost (capex)" suffix={market.currency} value={draft.capexMajor} step={1000} onChange={(v) => update("capexMajor", v)} />
          <NumberField label="O&M per year" suffix={market.currency} value={draft.omPerYearMajor} step={100} onChange={(v) => update("omPerYearMajor", v)} />
          <NumberField label="Discount rate" suffix="%" value={draft.discountRatePct} max={50} step={0.5} onChange={(v) => update("discountRatePct", v)} />
          <NumberField label="Analysis horizon" suffix="years" value={draft.analysisYears} min={1} max={40} onChange={(v) => update("analysisYears", Math.round(v))} />
          <NumberField label="Tariff escalation" suffix="%/yr" value={draft.escalationPct} max={30} step={0.5} onChange={(v) => update("escalationPct", v)} />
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

  const showPreview = step.slug === "simulate" || step.slug === "results";

  return (
    <div className="plan-shell">
      <nav aria-label="Plan steps">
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
