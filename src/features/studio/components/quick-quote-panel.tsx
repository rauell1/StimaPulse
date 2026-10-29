"use client";

import type { BuildableSystem, SizingCatalog } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import type { AreaCapacity } from "../geo";
import { formatCurrencyAmount } from "@/lib/format";

interface Props {
  sizing: BuildableSystem;
  catalog: SizingCatalog;
  draft: PlanDraft;
  onDraftChange: (patch: Partial<PlanDraft>) => void;
  capacity: AreaCapacity | null;
  annualSavingsMajor?: number | null;
  paybackYears?: number | null;
}

export function QuickQuotePanel({
  sizing,
  catalog,
  draft,
  onDraftChange,
  capacity,
  annualSavingsMajor,
  paybackYears,
}: Props) {
  const currency = sizing.cost.currency || "KES";
  const money = (val: number) => formatCurrencyAmount(val, currency, "KE", 0);

  // Available brands in the Kenya distributor catalog
  const panelBrands = Array.from(new Set(catalog.panels.map((p) => p.brand))).filter(Boolean).sort();
  const inverterBrands = Array.from(new Set(catalog.inverters.map((i) => i.brand))).filter(Boolean).sort();
  const batteryBrands = Array.from(new Set(catalog.batteries.map((b) => b.brand))).filter(Boolean).sort();

  const activePanelBrand = sizing.pv.panel.brand;
  const activeInverterBrand = sizing.inverter.product.brand;
  const activeBatteryBrand = sizing.battery.product?.brand ?? "";

  const pvCost = sizing.bom.lineItems.find((item) => item.itemId.startsWith("pv-"))?.total ?? (sizing.pv.panelCount * sizing.pv.panel.price);
  const inverterCost = sizing.bom.lineItems.find((item) => item.itemId.startsWith("inv-"))?.total ?? (sizing.inverter.units * sizing.inverter.product.price);
  const batteryCost = sizing.bom.lineItems.find((item) => item.itemId.startsWith("bat-"))?.total ?? (sizing.battery.modules * (sizing.battery.product?.price ?? 0));
  const bopAndInstall = sizing.cost.bos + sizing.cost.installation;

  return (
    <div className="studio-quick-quote-container" aria-labelledby="quick-quote-heading">
      {/* Educational workflow callout for new users */}
      <div className="studio-workflow-callout" role="note">
        <div className="studio-workflow-callout-header">
          <span className="studio-workflow-pill">Stage 1 of 2</span>
          <strong id="quick-quote-heading">Visual Design & Quick Quote</strong>
        </div>
        <p>
          Products below are selected directly from your <strong>Equipment Catalog</strong> at current distributor prices.
          When you save this project, you can calculate the <strong>Bankable Assessment</strong> (Stage 2) to simulate 8,760 hours of annual grid dispatch against verified KPLC tariffs and generate the formal client proposal.
        </p>
      </div>

      {/* Quick Quote Summary Card */}
      <div className="studio-quick-quote-card">
        <div className="studio-quick-quote-top">
          <div>
            <span className="studio-quick-quote-eyebrow">Quick Quote Estimate</span>
            <h3 className="studio-quick-quote-total">{money(sizing.cost.total)}</h3>
            <span className="studio-quick-quote-vat">Total estimated cost including 16% VAT & installation</span>
          </div>
          <div className="studio-quick-quote-kpis">
            <div className="studio-quick-quote-kpi">
              <span>Solar Capacity</span>
              <strong>{sizing.pv.actualKwp.toFixed(1)} kWp</strong>
            </div>
            <div className="studio-quick-quote-kpi">
              <span>Inverter Rating</span>
              <strong>{sizing.inverter.acKw.toFixed(0)} kW AC</strong>
            </div>
            <div className="studio-quick-quote-kpi">
              <span>Battery Storage</span>
              <strong>{sizing.battery.product ? `${sizing.battery.nameplateKwh.toFixed(1)} kWh` : "None"}</strong>
            </div>
            {paybackYears !== undefined && paybackYears !== null && (
              <div className="studio-quick-quote-kpi">
                <span>Estimated Payback</span>
                <strong>{paybackYears.toFixed(1)} yrs</strong>
              </div>
            )}
          </div>
        </div>

        {annualSavingsMajor !== undefined && annualSavingsMajor !== null && annualSavingsMajor > 0 && (
          <p className="studio-quick-quote-saving">
            Estimated 1st-year electricity bill saving: <strong>{money(annualSavingsMajor)} / year</strong>
          </p>
        )}
      </div>

      {/* Catalog Equipment Breakdown */}
      <div className="studio-catalog-products" aria-label="Catalog equipment schedule">
        <div className="studio-catalog-header">
          <h4>Selected Products from Catalogue</h4>
          <span className="studio-catalog-source">Prices synced with East African cost book</span>
        </div>

        <div className="studio-product-cards-grid">
          {/* PV Panels Card */}
          <div className="studio-product-card">
            <div className="studio-product-card-top">
              <span className="studio-product-type">Solar PV Panels</span>
              <span className="studio-product-cost">{money(pvCost)}</span>
            </div>
            <strong className="studio-product-title">
              {sizing.pv.panelCount} × {sizing.pv.panel.brand} {sizing.pv.panel.model}
            </strong>
            <p className="studio-product-specs">
              {sizing.pv.panel.watts}W Tier-1 Monocrystalline · {sizing.pv.actualKwp.toFixed(1)} kWp total
            </p>
            <div className="studio-product-picker">
              <label>
                <span>Preferred panel:</span>
                <select
                  value={draft.selectedPanelId ?? sizing.pv.panel.id}
                  onChange={(e) => onDraftChange({ selectedPanelId: e.target.value })}
                >
                  {panelBrands.map((brand) => (
                    <optgroup key={brand} label={brand}>
                      {catalog.panels
                        .filter((p) => p.brand === brand)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.model} ({p.watts}W) - {money(p.price)}/pc
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Inverter Card */}
          <div className="studio-product-card">
            <div className="studio-product-card-top">
              <span className="studio-product-type">Inverter System</span>
              <span className="studio-product-cost">{money(inverterCost)}</span>
            </div>
            <strong className="studio-product-title">
              {sizing.inverter.units} × {sizing.inverter.product.brand} {sizing.inverter.product.model}
            </strong>
            <p className="studio-product-specs">
              {sizing.inverter.acKw.toFixed(0)} kW AC output · {sizing.inverter.product.architecture} ({sizing.inverter.product.phase})
            </p>
            <div className="studio-product-picker">
              <label>
                <span>Preferred inverter:</span>
                <select
                  value={draft.selectedInverterId ?? sizing.inverter.product.id}
                  onChange={(e) => onDraftChange({ selectedInverterId: e.target.value })}
                >
                  {inverterBrands.map((brand) => (
                    <optgroup key={brand} label={brand}>
                      {catalog.inverters
                        .filter((i) => i.brand === brand)
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.model} ({i.ratedAcKw} kW {i.phase}) - {money(i.price)}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Battery Card */}
          <div className="studio-product-card">
            <div className="studio-product-card-top">
              <span className="studio-product-type">Battery Storage</span>
              <span className="studio-product-cost">{money(batteryCost)}</span>
            </div>
            {sizing.battery.product ? (
              <>
                <strong className="studio-product-title">
                  {sizing.battery.modules} × {sizing.battery.product.brand} {sizing.battery.product.model}
                </strong>
                <p className="studio-product-specs">
                  {sizing.battery.nameplateKwh.toFixed(1)} kWh total ({sizing.battery.usableKwh.toFixed(1)} kWh usable LiFePO4)
                </p>
                <div className="studio-product-picker">
                  <label>
                    <span>Preferred battery:</span>
                    <select
                      value={draft.selectedBatteryId ?? sizing.battery.product.id}
                      onChange={(e) => onDraftChange({ selectedBatteryId: e.target.value })}
                    >
                      {batteryBrands.map((brand) => (
                        <optgroup key={brand} label={brand}>
                          {catalog.batteries
                            .filter((b) => b.brand === brand)
                            .map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.model} ({b.moduleKwh} kWh) - {money(b.price)}/mod
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                </div>
              </>
            ) : (
              <>
                <strong className="studio-product-title">No Battery Selected</strong>
                <p className="studio-product-specs">Grid-tied solar self-consumption. Increase backup hours below to size a battery bank.</p>
              </>
            )}
          </div>

          {/* Balance of Plant Card */}
          <div className="studio-product-card">
            <div className="studio-product-card-top">
              <span className="studio-product-type">BoP, Cabling & Installation</span>
              <span className="studio-product-cost">{money(bopAndInstall)}</span>
            </div>
            <strong className="studio-product-title">Installation & Balance of Plant</strong>
            <p className="studio-product-specs">
              Certified DC/AC cabling, combiner boxes, switchgear, mounting rails, and certified contractor installation.
            </p>
            <div className="studio-bop-details">
              <span>Balance of System: {money(sizing.cost.bos)}</span>
              <span>Installation & labour: {money(sizing.cost.installation)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
