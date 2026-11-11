"use client";

import { latestFuelPrices } from "@/domain/fuel-prices";
import { KPLC_STANDARD_SURCHARGES, type ReviewedTariffProfile } from "@/domain/tariffs";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { extractScheduleRates, KPLC_SCHEDULES } from "../../sheet-helpers";
import { TariffBreakdown } from "../finance-checks";

interface Props {
  draft: PlanDraft;
  onDraftChange: (patch: Partial<PlanDraft>) => void;
  selectedTariffId: string;
  onSelectTariffId: (slug: string) => void;
  selectedSchedule: ReviewedTariffProfile | null;
  includeTariffAllIn: boolean;
  onIncludeTariffAllInChange: (allIn: boolean) => void;
}

export function PricesMoneyPanel({
  draft,
  onDraftChange,
  selectedTariffId,
  onSelectTariffId,
  selectedSchedule,
  includeTariffAllIn,
  onIncludeTariffAllInChange,
}: Props) {
  return (
    <section id="sheet-panel-d" className="studio-sheet-panel" aria-labelledby="sheet-panel-d-title">
      <header className="studio-sheet-panel-head">
        <span className="studio-sheet-letter" aria-hidden="true">D</span>
        <div>
          <h3 id="sheet-panel-d-title">Prices and money</h3>
          <p className="studio-note">
            Electricity and fuel prices, cost of money, and loan terms.
          </p>
        </div>
      </header>

      <div className="studio-tariff-preset-card">
        <div className="studio-field-grid">
          <label className="studio-field">
            <span>KPLC tariff schedule (EPRA gazetted)</span>
            <select
              value={selectedTariffId}
              onChange={event => {
                const nextSlug = event.target.value;
                onSelectTariffId(nextSlug);
                const chosen = KPLC_SCHEDULES.find(item => item.slug === nextSlug);
                if (!chosen) return;
                onDraftChange(extractScheduleRates(chosen, includeTariffAllIn));
              }}
            >
              <option value="">Custom or enter from electricity bill</option>
              {KPLC_SCHEDULES.map(schedule => {
                const rates = extractScheduleRates(schedule, includeTariffAllIn);
                return (
                  <option key={schedule.slug} value={schedule.slug}>
                    {schedule.customerClass} (KES {rates.peakPriceMajor.toFixed(2)}/kWh
                    {rates.peakPriceMajor > rates.offPeakPriceMajor
                      ? `, off-peak ${rates.offPeakPriceMajor.toFixed(2)}`
                      : ""}
                    )
                  </option>
                );
              })}
            </select>
          </label>
          <label className="studio-check">
            <input
              type="checkbox"
              checked={includeTariffAllIn}
              onChange={event => {
                const allIn = event.target.checked;
                onIncludeTariffAllInChange(allIn);
                const chosen = KPLC_SCHEDULES.find(item => item.slug === selectedTariffId);
                if (!chosen) return;
                onDraftChange(extractScheduleRates(chosen, allIn));
              }}
            />
            <span>Include KPLC fuel, forex, levies and 16% VAT (all-in billed rate)</span>
          </label>
        </div>
        {selectedSchedule && includeTariffAllIn && (
          <TariffBreakdown
            baseRateMinor={Math.min(
              ...selectedSchedule.structure.energyWindows.map(window => window.pricePerKwhMinor),
            )}
            surcharges={selectedSchedule.structure.surcharges ?? KPLC_STANDARD_SURCHARGES}
            label={selectedSchedule.structure.energyWindows.length > 1 ? "off-peak" : "billed"}
          />
        )}
      </div>

      <div className="studio-field-grid">
        <label className="studio-field">
          <span>Electricity price (KES per kWh)</span>
          <input
            type="number"
            min={0}
            max={1000}
            step={0.5}
            value={draft.offPeakPriceMajor}
            onChange={event => {
              const next = Number(event.target.value);
              if (Number.isFinite(next) && next >= 0) {
                onDraftChange({
                  offPeakPriceMajor: next,
                  peakPriceMajor: Math.max(draft.peakPriceMajor, next),
                });
              }
            }}
          />
        </label>

        <label className="studio-field">
          <span>Evening peak price (KES per kWh)</span>
          <input
            type="number"
            min={0}
            max={1000}
            step={0.5}
            value={draft.peakPriceMajor}
            onChange={event => {
              const next = Number(event.target.value);
              if (Number.isFinite(next) && next >= 0) {
                onDraftChange({ peakPriceMajor: next });
              }
            }}
          />
        </label>

        {draft.hasGenerator && (
          <label className="studio-field">
            <span>
              Diesel price (KES per litre, EPRA Nairobi: {(latestFuelPrices().dieselMinor / 100).toFixed(2)})
            </span>
            <input
              type="number"
              min={0}
              max={1000}
              step={0.5}
              value={draft.fuelPricePerLMajor}
              onChange={event => {
                const next = Number(event.target.value);
                if (Number.isFinite(next) && next >= 0) {
                  onDraftChange({ fuelPricePerLMajor: next });
                }
              }}
            />
          </label>
        )}

        {draft.exportAllowed && (
          <>
            <label className="studio-field">
              <span>Paid for power sold (KES per kWh)</span>
              <input
                type="number"
                min={0}
                max={1000}
                step={0.5}
                value={draft.exportPricePerKwhMajor ?? 0}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next) && next >= 0) {
                    onDraftChange({ exportPricePerKwhMajor: next });
                  }
                }}
              />
            </label>
            <label className="studio-field">
              <span>Grid export compensation method</span>
              <select
                value={draft.netting ?? "feed-in"}
                onChange={event => onDraftChange({ netting: event.target.value as PlanDraft["netting"] })}
              >
                <option value="feed-in">Feed-in tariff (each exported kWh credited)</option>
                <option value="net-metering">Net metering (exports offset billed imports)</option>
              </select>
            </label>
          </>
        )}

        <label className="studio-field">
          <span>Share borrowed (%), 0 for cash</span>
          <input
            type="number"
            min={0}
            max={100}
            step={5}
            value={draft.debtFractionPct}
            onChange={event => {
              const next = Number(event.target.value);
              if (Number.isFinite(next)) {
                onDraftChange({ debtFractionPct: Math.min(100, Math.max(0, next)) });
              }
            }}
          />
        </label>

        {draft.debtFractionPct > 0 && (
          <label className="studio-field">
            <span>Loan interest (% a year)</span>
            <input
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={draft.loanInterestRatePct}
              onChange={event => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) {
                  onDraftChange({ loanInterestRatePct: Math.min(50, Math.max(0, next)) });
                }
              }}
            />
          </label>
        )}

        {draft.debtFractionPct > 0 && (
          <label className="studio-field">
            <span>Loan term (years)</span>
            <input
              type="number"
              min={1}
              max={30}
              step={1}
              value={draft.loanTermYears}
              onChange={event => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) {
                  onDraftChange({ loanTermYears: Math.min(30, Math.max(1, Math.round(next))) });
                }
              }}
            />
          </label>
        )}
      </div>

      <details className="studio-details">
        <summary>Peak hours, escalation, discount rate and fixed total cost override</summary>
        <div className="studio-stack studio-details-body">
          <div className="studio-field-grid">
            <label className="studio-field">
              <span>Peak price starts (hour)</span>
              <input
                type="number"
                min={0}
                max={23}
                step={1}
                value={draft.peakStartHour}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ peakStartHour: Math.min(23, Math.max(0, Math.round(next))) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Peak price ends (hour)</span>
              <input
                type="number"
                min={1}
                max={24}
                step={1}
                value={draft.peakEndHour}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ peakEndHour: Math.min(24, Math.max(1, Math.round(next))) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Electricity price rise per year (%)</span>
              <input
                type="number"
                min={-10}
                max={30}
                step={0.5}
                value={draft.escalationPct}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ escalationPct: Math.min(30, Math.max(-10, next)) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Cost of money, discount rate (%)</span>
              <input
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={draft.discountRatePct}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ discountRatePct: Math.min(50, Math.max(0, next)) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Years to assess</span>
              <input
                type="number"
                min={1}
                max={40}
                step={1}
                value={draft.analysisYears}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ analysisYears: Math.min(40, Math.max(1, Math.round(next))) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Demand charge (KES per {draft.demandChargeUnit} per month)</span>
              <input
                type="number"
                min={0}
                max={100_000}
                step={10}
                value={draft.demandChargePerKwMajor ?? 0}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ demandChargePerKwMajor: next > 0 ? next : null });
                }}
              />
            </label>
            {draft.demandChargeUnit === "kVA" && draft.demandChargePerKwMajor !== null && (
              <label className="studio-field">
                <span>Power factor (kW per kVA)</span>
                <input
                  type="number"
                  min={0.5}
                  max={1}
                  step={0.01}
                  value={draft.powerFactor}
                  onChange={event => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next) && next >= 0.5 && next <= 1) onDraftChange({ powerFactor: next });
                  }}
                />
              </label>
            )}
            <label className="studio-field">
              <span>Yearly maintenance cost increase (%/yr)</span>
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={draft.omEscalationPct ?? 0}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ omEscalationPct: Math.min(30, Math.max(0, next)) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Battery replacement year</span>
              <input
                type="number"
                min={0}
                max={40}
                step={1}
                value={draft.batteryReplacementYear ?? 10}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ batteryReplacementYear: Math.min(40, Math.max(0, Math.round(next))) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Battery replacement cost override (KES)</span>
              <input
                type="number"
                min={0}
                max={1e10}
                step={1000}
                value={draft.batteryReplacementCostMajor ?? 0}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next) && next >= 0) onDraftChange({ batteryReplacementCostMajor: next });
                }}
              />
            </label>
          </div>

          <label className="studio-check">
            <input
              type="checkbox"
              checked={draft.autoCost}
              onChange={event => onDraftChange({ autoCost: event.target.checked })}
            />
            <span>Use our estimated cost for the equipment and installation</span>
          </label>

          {!draft.autoCost && (
            <div className="studio-field-grid">
              <label className="studio-field">
                <span>Total cost override (KES)</span>
                <input
                  type="number"
                  min={0}
                  max={1e10}
                  step={1000}
                  value={draft.capexMajor}
                  onChange={event => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next) && next >= 0) onDraftChange({ capexMajor: next });
                  }}
                />
              </label>
              <label className="studio-field">
                <span>Maintenance per year override (KES)</span>
                <input
                  type="number"
                  min={0}
                  max={1e9}
                  step={1000}
                  value={draft.omPerYearMajor}
                  onChange={event => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next) && next >= 0) onDraftChange({ omPerYearMajor: next });
                  }}
                />
              </label>
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
