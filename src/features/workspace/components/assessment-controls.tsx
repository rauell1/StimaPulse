"use client";

import { useState } from "react";

import { MONTH_NAMES, solarResourceFor } from "@/domain/solar-resource";
import { shadeGridFor, shadingLossFrac, SHADE_PRESETS } from "@/domain/shading";
import { seasonalProfileFor, type PlanDraft } from "@/features/workspace/plan-draft";

export function NumberField({
  label, value, onChange, min = 0, max, step = 1, suffix, hint, placeholder, blankWhenZero = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hint?: string;
  placeholder?: string;
  /** Shows an empty box (with the placeholder) instead of 0 until a value is entered. */
  blankWhenZero?: boolean;
}) {
  const display = (n: number) => (!Number.isFinite(n) || (blankWhenZero && n === 0) ? "" : String(n));
  // Keep what the person typed (for example "0." on the way to "0.5") and
  // only replace it when the value changes from outside the field.
  const [text, setText] = useState(() => display(value));
  const [shownValue, setShownValue] = useState(value);
  if (value !== shownValue) {
    setShownValue(value);
    setText(display(value));
  }
  return <label>
    <span className="field-name">{label}{suffix ? <small> ({suffix})</small> : null}</span>
    <input type="number" value={blankWhenZero ? text : Number.isFinite(value) ? value : ""} min={min} max={max} step={step} placeholder={placeholder}
      onChange={event => {
        const next = event.target.valueAsNumber;
        const parsed = Number.isFinite(next) ? next : 0;
        setText(event.target.value);
        setShownValue(parsed);
        onChange(parsed);
      }} />
    {hint ? <small className="field-hint">{hint}</small> : null}
  </label>;
}

export function Toggle({ label, checked, onChange }: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return <label className="toggle-field">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
    {label}
  </label>;
}

export function isFlatSolarOverride(draft: PlanDraft): boolean {
  const market = solarResourceFor(draft.countryCode);
  return Boolean(draft.monthlyPeakSunHours?.some(
    (value, index) => Math.abs(value - market.monthlyPeakSunHours[index]) > 1e-9,
  ));
}

export function SeasonalSolarEditor({ draft, update }: {
  draft: PlanDraft;
  update: <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => void;
}) {
  const seasonal = seasonalProfileFor(draft);
  const max = Math.max(...seasonal.monthlyPeakSunHours, 0.1);
  const snowMonths = new Set(seasonal.snowMonths);
  const selected = draft.solarMonth - 1;
  return <div className="solar-seasonal">
    <label>
      <span className="field-name">Representative Month</span>
      <select value={draft.solarMonth} onChange={event => update("solarMonth", Number(event.target.value))}>
        {MONTH_NAMES.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
      </select>
      <small className="field-hint">The preview simulates this month&apos;s solar resource; the annual assessment uses all 12 months.</small>
    </label>
    <div className="solar-seasonal-strip" role="img"
      aria-label={`Seasonal insolation: ${seasonal.monthlyPeakSunHours.map((value, index) => `${MONTH_NAMES[index]} ${value.toFixed(1)}`).join(", ")}`}>
      {seasonal.monthlyPeakSunHours.map((value, index) => {
        const isSelected = index === selected;
        const isSnow = snowMonths.has(index + 1);
        return <div key={MONTH_NAMES[index]} className="solar-seasonal-col"
          title={`${MONTH_NAMES[index]}: ${value.toFixed(1)} kWh/m2/day${isSnow ? " - snow" : ""}`}>
          <svg className={`solar-seasonal-bar${isSelected ? " is-selected" : isSnow ? " is-snow" : ""}`} viewBox="0 0 10 100" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y={100 - Math.max(4, (value / max) * 100)} width="10" height={Math.max(4, (value / max) * 100)} rx="1.5" />
          </svg>
          <span className="solar-seasonal-value">{value.toFixed(1)}</span>
          <span className="solar-seasonal-month">{MONTH_NAMES[index].slice(0, 3)}</span>
        </div>;
      })}
    </div>
    <small className="field-hint">
      Monthly plane-of-array insolation (kWh/m2/day) at {seasonal.tiltDeg} deg tilt.
      {seasonal.snowMonths.length > 0 ? ` Snow derates winter output by ${(seasonal.snowLossFrac * 100).toFixed(0)}%.` : ""}
    </small>
  </div>;
}

export function RooftopShadingControl({ draft, update }: {
  draft: PlanDraft;
  update: <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => void;
}) {
  const shadeGrid = shadeGridFor(draft.shadePreset);
  const lossPct = shadeGrid
    ? Math.round(shadingLossFrac(shadeGrid, seasonalProfileFor(draft).monthlyPeakSunHours) * 100)
    : 0;
  return <label>
    <span className="field-name">Rooftop Shading</span>
    <select value={draft.shadePreset}
      onChange={event => update("shadePreset", event.target.value as PlanDraft["shadePreset"])}>
      {Object.values(SHADE_PRESETS).map(preset => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
    </select>
    <small className="field-hint">
      {SHADE_PRESETS[draft.shadePreset].description}
      {draft.shadePreset !== "none" ? ` Reduces annual solar yield by approx. ${lossPct}%.` : ""}
    </small>
  </label>;
}
