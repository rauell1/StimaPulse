"use client";

import { useState } from "react";
import { COUNTIES, type County } from "../../county-sunshine";
import { polygonAreaM2, type AreaCapacity, type LngLat } from "../../geo";
import { LOAD_PRESETS, presetCurve } from "../../load-presets";
import {
  dailyKwhFromMonthlyBill,
  monthlyBillFromDailyKwh,
  reshapeLoadToPeakKw,
  scaleLoadToDailyKwh,
} from "../../sheet-helpers";
import type { StudioLoad, StudioSite } from "../../types";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import type { EvSettings } from "../load-profile-editor";
import { LoadProfileEditor } from "../load-profile-editor";
import { SiteMap } from "../site-map";
import { latestFuelPrices } from "@/domain/fuel-prices";

interface Props {
  site: StudioSite;
  onSiteChange: (site: StudioSite) => void;
  county: County | null;
  view: { center: LngLat; zoom: number };
  onViewChange: (view: { center: LngLat; zoom: number }) => void;
  capacity: AreaCapacity | null;
  panelWatts: number;
  load: StudioLoad;
  onLoadChange: (load: StudioLoad) => void;
  ev: EvSettings;
  onEvChange: (ev: EvSettings) => void;
  dailyKwh: number;
  peakKw: number;
  draft: PlanDraft;
  onDraftChange: (patch: Partial<PlanDraft>) => void;
}

export function SitePowerPanel({
  site,
  onSiteChange,
  county,
  view,
  onViewChange,
  capacity,
  panelWatts,
  load,
  onLoadChange,
  ev,
  onEvChange,
  dailyKwh,
  peakKw,
  draft,
  onDraftChange,
}: Props) {
  const [energyInputBasis, setEnergyInputBasis] = useState<"daily" | "monthly" | "bill">("daily");
  const effectiveRate = draft.offPeakPriceMajor > 0 ? draft.offPeakPriceMajor : 28;
  const monthlyKwh = Math.round(dailyKwh * (365 / 12));
  const monthlyBillKes = monthlyBillFromDailyKwh(dailyKwh, effectiveRate);

  const applyPreset = (presetId: string) => {
    const preset = LOAD_PRESETS.find(item => item.id === presetId);
    if (!preset) return;
    onLoadChange({ ...load, presetId: preset.id, kwByHour: presetCurve(preset) });
    onEvChange(
      preset.ev ?? {
        chargerCount: 0,
        chargerPowerKw: ev.chargerPowerKw,
        daytimeFlexibleKwh: 0,
        eveningKwh: 0,
      },
    );
  };

  return (
    <section id="sheet-panel-a" className="studio-sheet-panel" aria-labelledby="sheet-panel-a-title">
      <header className="studio-sheet-panel-head">
        <span className="studio-sheet-letter" aria-hidden="true">A</span>
        <div>
          <h3 id="sheet-panel-a-title">Site and power use</h3>
          <p className="studio-note">Where the site is and how much power it uses in a day, a month or on your KPLC bill.</p>
        </div>
      </header>

      <div className="studio-sheet-input-basis">
        <span className="studio-note">Enter electricity use from:</span>
        <div className="studio-segmented" role="group" aria-label="Enter electricity use from">
          <button
            type="button"
            aria-pressed={energyInputBasis === "daily"}
            onClick={() => setEnergyInputBasis("daily")}
          >
            Daily kWh
          </button>
          <button
            type="button"
            aria-pressed={energyInputBasis === "monthly"}
            onClick={() => setEnergyInputBasis("monthly")}
          >
            Monthly kWh
          </button>
          <button
            type="button"
            aria-pressed={energyInputBasis === "bill"}
            onClick={() => setEnergyInputBasis("bill")}
          >
            Monthly KPLC bill (KES)
          </button>
        </div>
      </div>

      <div className="studio-field-grid">
        <label className="studio-field">
          <span>Project name</span>
          <input
            value={site.projectName}
            maxLength={120}
            onChange={event => onSiteChange({ ...site, projectName: event.target.value })}
            placeholder="Kisumu Health Centre solar"
          />
        </label>

        <label className="studio-field">
          <span>County</span>
          <select
            value={site.countySlug ?? ""}
            onChange={event => {
              const chosen = COUNTIES.find(item => item.slug === event.target.value);
              onSiteChange({
                ...site,
                countySlug: chosen?.slug ?? null,
                siteName: chosen ? `${chosen.name} County` : site.siteName,
              });
              if (chosen) onViewChange({ center: [chosen.lng, chosen.lat], zoom: 15 });
            }}
          >
            <option value="">
              {county && !site.countySlug ? `${county.name} (from the map)` : "Choose a county"}
            </option>
            {[...COUNTIES]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map(item => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
          </select>
        </label>

        <label className="studio-field">
          <span>Usage pattern</span>
          <select value={load.presetId} onChange={event => applyPreset(event.target.value)}>
            {LOAD_PRESETS.map(preset => (
              <option key={preset.id} value={preset.id}>
                {preset.label} ({preset.dailyKwh} kWh/day)
              </option>
            ))}
            {load.presetId === "custom" && <option value="custom">Custom hourly shape</option>}
          </select>
        </label>

        {energyInputBasis === "bill" && (
          <label className="studio-field">
            <span>Average monthly KPLC bill (KES)</span>
            <input
              type="number"
              min={0}
              max={100_000_000}
              step={500}
              value={monthlyBillKes}
              onChange={event => {
                const nextBill = Number(event.target.value);
                if (Number.isFinite(nextBill) && nextBill >= 0) {
                  const derivedDaily = dailyKwhFromMonthlyBill(nextBill, effectiveRate);
                  onLoadChange(scaleLoadToDailyKwh(load, derivedDaily));
                }
              }}
            />
            <small className="studio-note">
              About {monthlyKwh.toLocaleString("en-KE")} kWh/month at KES {effectiveRate.toFixed(2)}/kWh
            </small>
          </label>
        )}

        {energyInputBasis === "monthly" && (
          <label className="studio-field">
            <span>Monthly electricity use (kWh/month)</span>
            <input
              type="number"
              min={0}
              max={30_000_000}
              step={10}
              value={monthlyKwh}
              onChange={event => {
                const nextMonthly = Number(event.target.value);
                if (Number.isFinite(nextMonthly) && nextMonthly >= 0) {
                  onLoadChange(scaleLoadToDailyKwh(load, nextMonthly / (365 / 12)));
                }
              }}
            />
            <small className="studio-note">
              About KES {monthlyBillKes.toLocaleString("en-KE")}/month at KES {effectiveRate.toFixed(2)}/kWh
            </small>
          </label>
        )}

        <label className="studio-field">
          <span>How much power the site uses in a day (kWh)</span>
          <input
            type="number"
            min={1}
            max={1_000_000}
            step={1}
            value={Math.round(dailyKwh * 10) / 10}
            onChange={event => {
              const next = Number(event.target.value);
              if (Number.isFinite(next) && next >= 0) {
                onLoadChange(scaleLoadToDailyKwh(load, next));
              }
            }}
          />
        </label>

        <label className="studio-field">
          <span>Highest power draw at one time (kW)</span>
          <input
            type="number"
            min={0.5}
            max={100_000}
            step={0.5}
            value={Math.round(peakKw * 10) / 10}
            onChange={event => {
              const next = Number(event.target.value);
              if (Number.isFinite(next) && next > 0) {
                onLoadChange(reshapeLoadToPeakKw(load, next));
              }
            }}
          />
        </label>

        <label className="studio-field">
          <span>Power to keep on in a blackout (kW)</span>
          <input
            type="number"
            min={0}
            max={100_000}
            step={0.5}
            value={draft.essentialLoadKw}
            onChange={event => {
              const next = Number(event.target.value);
              if (Number.isFinite(next) && next >= 0) {
                onDraftChange({
                  essentialLoadKw: next,
                  ...(next > 0 && draft.backupHours > 0 && draft.architecture === "grid-tied" ? { architecture: "hybrid" } : {}),
                });
              }
            }}
          />
        </label>

        <label className="studio-field">
          <span>Hours of backup power needed</span>
          <input
            type="number"
            min={0}
            max={72}
            step={0.5}
            value={draft.backupHours}
            onChange={event => {
              const next = Number(event.target.value);
              if (Number.isFinite(next) && next >= 0) {
                onDraftChange({
                  backupHours: Math.min(72, next),
                  ...(next > 0 && draft.architecture === "grid-tied" ? { architecture: "hybrid" } : {}),
                });
              }
            }}
          />
        </label>

        <div className="studio-field">
          <span>Panels go on</span>
          <div className="studio-segmented" role="group" aria-label="Panels go on">
            <button
              type="button"
              aria-pressed={site.surface === "rooftop"}
              onClick={() => onSiteChange({ ...site, surface: "rooftop" })}
            >
              A roof
            </button>
            <button
              type="button"
              aria-pressed={site.surface === "ground"}
              onClick={() => onSiteChange({ ...site, surface: "ground" })}
            >
              The ground
            </button>
          </div>
        </div>
      </div>

      <div className="studio-field-grid">
        <label className="studio-check">
          <input
            type="checkbox"
            checked={draft.gridAvailable}
            disabled={draft.architecture === "grid-tied"}
            onChange={event => {
              const gridAvailable = event.target.checked;
              onDraftChange({
                gridAvailable,
                exportAllowed: gridAvailable ? draft.exportAllowed : false,
                ...(draft.architecture === "off-grid" && gridAvailable ? { architecture: "hybrid" } : {}),
                ...(draft.architecture === "hybrid" && !gridAvailable ? { architecture: "off-grid" } : {}),
              });
            }}
          />
          <span>
            {draft.architecture === "grid-tied"
              ? "Grid power connected (Required for grid-tied C&I inverters)"
              : draft.gridAvailable
                ? "Grid power available (National grid / KPLC connected)"
                : "No grid connection (100% off-grid standalone microgrid)"}
          </span>
        </label>
        <label className="studio-check">
          <input
            type="checkbox"
            checked={draft.exportAllowed && draft.gridAvailable}
            disabled={!draft.gridAvailable}
            onChange={event => onDraftChange({ exportAllowed: event.target.checked })}
          />
          <span>Extra solar can be sold to the grid</span>
        </label>
        {draft.gridAvailable && !draft.exportAllowed && (
          <label className="studio-field">
            <span>Solar array size aims to</span>
            <select
              value={draft.pvSizingGoal}
              onChange={event => onDraftChange({ pvSizingGoal: event.target.value as PlanDraft["pvSizingGoal"] })}
            >
              <option value="daily-energy">Cover the power used while the sun is up</option>
              <option value="least-waste">Waste as little solar as possible (at most 10%)</option>
            </select>
          </label>
        )}
        <label className="studio-check">
          <input
            type="checkbox"
            checked={draft.hasGenerator}
            onChange={event => {
              const hasGenerator = event.target.checked;
              const epraDieselMajor = Math.round(latestFuelPrices().dieselMinor) / 100;
              onDraftChange({
                hasGenerator,
                ...(hasGenerator && draft.fuelPricePerLMajor === 0 ? { fuelPricePerLMajor: epraDieselMajor } : {}),
              });
            }}
          />
          <span>The site has a backup generator</span>
        </label>
        {draft.hasGenerator && (
          <label className="studio-field">
            <span>Generator capacity (kW)</span>
            <input
              type="number"
              min={1}
              max={100_000}
              step={0.5}
              value={draft.generatorKw}
              onChange={event => {
                const next = Number(event.target.value);
                if (Number.isFinite(next) && next >= 0) onDraftChange({ generatorKw: next });
              }}
            />
          </label>
        )}
      </div>

      <details className="studio-details">
        <summary>
          Outline roof or land on satellite map
          {capacity ? ` (fits up to ${capacity.maxKwp.toFixed(1)} kWp)` : ""}
        </summary>
        <div className="studio-stack studio-details-body">
          <SiteMap
            ring={site.ring}
            onRingChange={ring => onSiteChange({ ...site, ring })}
            center={view.center}
            zoom={view.zoom}
            onViewChange={(center, zoom) => onViewChange({ center, zoom })}
            surface={site.surface}
          />
          <p className="studio-note">
            {capacity
              ? `Outlined ${Math.round(polygonAreaM2(site.ring)).toLocaleString("en-KE")} m² (${Math.round(capacity.usableAreaM2).toLocaleString("en-KE")} m² usable) fits up to ${capacity.moduleCount} panels (${panelWatts} W each), or ${capacity.maxKwp.toFixed(1)} kWp.`
              : "Click corners on the satellite map to cap solar at the roof or ground area available."}
          </p>

          <div className="studio-field-grid">
            <label className="studio-field">
              <span>Expected power outage length per cut (hours)</span>
              <input
                type="number"
                min={0}
                max={24}
                step={0.5}
                value={draft.outageDurationHours}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next) && next >= 0) onDraftChange({ outageDurationHours: Math.min(24, next) });
                }}
              />
            </label>
            {draft.outageDurationHours > 0 && (
              <label className="studio-field">
                <span>Typical outage start time (hour of day)</span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  step={1}
                  value={draft.outageStartHour}
                  onChange={event => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next)) onDraftChange({ outageStartHour: Math.min(23, Math.max(0, Math.round(next))) });
                  }}
                />
              </label>
            )}
          </div>
        </div>
      </details>

      <details className="studio-details">
        <summary>
          Electric vehicle (EV) fleet and customer charging
          {ev.chargerCount > 0 ? ` (${ev.chargerCount} chargers · ${(ev.daytimeFlexibleKwh + ev.eveningKwh).toFixed(0)} kWh/day)` : " (optional)"}
        </summary>
        <div className="studio-stack studio-details-body">
          <label className="studio-check">
            <input
              type="checkbox"
              checked={ev.chargerCount > 0}
              onChange={event => {
                if (event.target.checked) {
                  onEvChange({ chargerCount: 2, chargerPowerKw: 7, daytimeFlexibleKwh: 28, eveningKwh: 14 });
                } else {
                  onEvChange({ chargerCount: 0, chargerPowerKw: 7, daytimeFlexibleKwh: 0, eveningKwh: 0 });
                }
              }}
            />
            <span>This site provides Electric Vehicle (EV) charging</span>
          </label>

          {ev.chargerCount > 0 && (
            <div className="studio-field-grid">
              <label className="studio-field">
                <span>EV chargers (count)</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  step={1}
                  value={ev.chargerCount}
                  onChange={event =>
                    onEvChange({ ...ev, chargerCount: Math.max(1, Math.round(Number(event.target.value) || 1)) })
                  }
                />
              </label>
              <label className="studio-field">
                <span>Charger power rating (kW)</span>
                <input
                  type="number"
                  min={1}
                  max={350}
                  step={0.5}
                  value={ev.chargerPowerKw}
                  onChange={event =>
                    onEvChange({ ...ev, chargerPowerKw: Math.max(1, Number(event.target.value) || 7) })
                  }
                />
              </label>
              <label className="studio-field">
                <span>Daytime charging energy (kWh a day)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={ev.daytimeFlexibleKwh}
                  onChange={event =>
                    onEvChange({ ...ev, daytimeFlexibleKwh: Math.max(0, Number(event.target.value) || 0) })
                  }
                />
              </label>
              <label className="studio-field">
                <span>Evening charging energy (kWh a day)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={ev.eveningKwh}
                  onChange={event =>
                    onEvChange({ ...ev, eveningKwh: Math.max(0, Number(event.target.value) || 0) })
                  }
                />
              </label>
            </div>
          )}
        </div>
      </details>

      <details className="studio-details" open={load.presetId === "custom"}>
        <summary>24-hour demand shape (drag hourly bars to reshape)</summary>
        <div className="studio-stack studio-details-body">
          <LoadProfileEditor load={load} onLoadChange={onLoadChange} ev={ev} onEvChange={onEvChange} />
        </div>
      </details>
    </section>
  );
}
