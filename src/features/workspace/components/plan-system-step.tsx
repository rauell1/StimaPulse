"use client";

import { latestFuelPrices } from "@/domain/fuel-prices";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { NumberField, Toggle } from "./assessment-controls";
import { EquipmentSelection } from "./equipment-selection";
import { RecommendationCard } from "./recommendation-card";
import { SectionTabs } from "./section-tabs";
import type { PlanStepperState } from "./use-plan-stepper";
import { WorkbookSizingOptions } from "./workbook-sizing-options";

/** Step 2 of the assessment: the suggested system and the equipment choices. */
export function PlanSystemStep({ s }: { s: PlanStepperState }) {
  const { step, draft, setDraft, equipmentCatalog, catalog, market, inverterBrands, update } = s;

  return (
    <div className="calc-col calc-col-equipment" hidden={step !== 1}>
      <div className="calc-col-header">
        <div className="calc-col-title">
          <span className="calc-col-num">2</span>
          <h2 id="assessment-step-1" tabIndex={-1}>Your system</h2>
        </div>
        <span className="calc-col-hint">Suggested from your answers</span>
      </div>
      <div className="calc-section-body">
        <SectionTabs label="System sections" sections={["Suggested system", "Engineering", "Costs and returns", "Financing", "Generator backup"]}>
        <div data-section="0">
        {equipmentCatalog.ready && <RecommendationCard draft={draft} catalog={catalog} />}

        <details className="engineering-details is-spaced" open={!draft.autoSize}>
          <summary>
            {draft.autoSize
              ? "Customize equipment and sizing (optional)"
              : "Manual sizing and equipment selection"}
          </summary>
          <div className="customize-equipment-body ws-form is-full">
            <div className="system-suggest-card">
              <label className="toggle-field system-suggest-toggle">
                <input
                  type="checkbox"
                  checked={draft.autoSize}
                  onChange={(e) => update("autoSize", e.target.checked)}
                />
                <div className="system-suggest-text">
                  <strong>Suggest a system for me</strong>
                  <small>
                    {draft.autoSize
                      ? "Automatic catalog sizing is enabled. Uncheck to configure manual capacities."
                      : "Manual sizing active: enter your custom capacities below."}
                  </small>
                </div>
              </label>
            </div>
            {!draft.autoSize && (
              <div className="plan-manual-sizing">
                <div className="plan-size-choice">
                  <div>
                    <NumberField
                      label="Solar array size"
                      suffix="kWp DC"
                      value={draft.pvKwp}
                      step={0.5}
                      onChange={(v) => update("pvKwp", v)}
                    />
                  </div>
                  <div className="plan-size-or">OR</div>
                  <div>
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
            {equipmentCatalog.ready && (
              <EquipmentSelection
                draft={draft}
                catalog={catalog}
                onChange={(patch) => setDraft({ ...draft, ...patch })}
              />
            )}
            <WorkbookSizingOptions draft={draft} onChange={(patch) => setDraft({ ...draft, ...patch })} />
          </div>
        </details>

        </div>

        <details className="engineering-details is-spaced" data-section="1">
          <summary>Engineering options</summary>
          <div className="ws-form is-full">
            <label>
              <span className="field-name">Architecture</span>
              <select value={draft.architecture} onChange={(e) => update("architecture", e.target.value as PlanDraft["architecture"])}>
                <option value="auto">Automatic</option>
                <option value="hybrid">Hybrid</option>
                <option value="grid-tied">Grid-tied</option>
                <option value="off-grid">Off-grid</option>
              </select>
            </label>
            <label>
              <span className="field-name">Phase</span>
              <select value={draft.phase} onChange={(e) => update("phase", e.target.value as PlanDraft["phase"])}>
                <option value="auto">Automatic</option>
                <option value="1P">Single phase</option>
                <option value="3P">Three phase</option>
              </select>
            </label>
            <label>
              <span className="field-name">Inverter brand</span>
              <select value={draft.preferredBrand} onChange={(e) => update("preferredBrand", e.target.value)}>
                <option value="auto">Best catalog match</option>
                {inverterBrands.map((brand) => (
                  <option key={brand} value={brand}>{brand}</option>
                ))}
              </select>
            </label>
            <NumberField label="Panel power" suffix="W" value={draft.panelWatts} step={5} min={100} max={1000} onChange={(v) => update("panelWatts", v)} />
            <NumberField label="Solar to inverter ratio (DC/AC)" value={draft.dcAcRatio} step={0.05} min={0.8} max={2} onChange={(v) => update("dcAcRatio", v)} />
            <NumberField label="Lowest site temperature" suffix="°C" value={draft.minimumAmbientC} min={-20} max={40} onChange={(v) => update("minimumAmbientC", v)} />
            <label>
              <span className="field-name">How cables are run</span>
              <select value={draft.installationMethod} onChange={(e) => update("installationMethod", e.target.value as PlanDraft["installationMethod"])}>
                <option value="free-air">Free air</option>
                <option value="conduit">Conduit</option>
                <option value="bundled">Bundled</option>
              </select>
            </label>
            <NumberField label="Temperature around the cables" suffix="°C" value={draft.cableAmbientC} min={-20} max={70} onChange={(v) => update("cableAmbientC", v)} />
          </div>
        </details>

        <details className="engineering-details is-spaced" data-section="2">
          <summary>Cost and return assumptions</summary>
          <div className="ws-form is-full">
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

        <details className="engineering-details is-spaced" data-section="3">
          <summary>Financing</summary>
          <div className="ws-form is-full">
            <NumberField label="Loan share" suffix="%" value={draft.debtFractionPct} max={100} step={5} onChange={(v) => update("debtFractionPct", v)} hint="Percentage of capital cost financed by debt. Set to 0 for fully equity-funded." />
            <NumberField label="Yearly interest rate" suffix="%/year" value={draft.loanInterestRatePct} max={50} step={0.5} onChange={(v) => update("loanInterestRatePct", v)} />
            <NumberField label="Loan term" suffix="years" value={draft.loanTermYears} min={1} max={30} onChange={(v) => update("loanTermYears", Math.round(v))} />
            <NumberField label="Discount rate" suffix="%" value={draft.discountRatePct} max={50} step={0.5} onChange={(v) => update("discountRatePct", v)} />
            <NumberField label="Years to analyse" suffix="years" value={draft.analysisYears} min={1} max={40} onChange={(v) => update("analysisYears", Math.round(v))} />
            <NumberField label="Yearly electricity price increase" suffix="%/year" value={draft.escalationPct} max={30} step={0.5} onChange={(v) => update("escalationPct", v)} />
          </div>
        </details>

        <details className="engineering-details is-spaced" data-section="4">
          <summary>Generator backup</summary>
          <div className="ws-form is-full">
            <Toggle
              label="Generator available"
              checked={draft.hasGenerator}
              onChange={(v) => {
                update("hasGenerator", v);
                if (v && draft.countryCode === "KE" && draft.fuelPricePerLMajor === 0) {
                  update("fuelPricePerLMajor", latestFuelPrices().dieselMinor / 100);
                }
              }}
            />
            {draft.hasGenerator && (
              <>
                <NumberField label="Generator Capacity" suffix="kW" value={draft.generatorKw} step={0.5} onChange={(v) => update("generatorKw", v)} />
                <NumberField
                  label="Fuel Price"
                  suffix={`${market.currency}/litre`}
                  value={draft.fuelPricePerLMajor}
                  step={1}
                  onChange={(v) => update("fuelPricePerLMajor", v)}
                  hint={draft.countryCode === "KE" ? `EPRA Nairobi diesel from ${latestFuelPrices().effectiveFrom}: KES ${(latestFuelPrices().dieselMinor / 100).toFixed(2)} per litre` : undefined}
                />
              </>
            )}
          </div>
        </details>
        </SectionTabs>
      </div>
    </div>
  );
}
