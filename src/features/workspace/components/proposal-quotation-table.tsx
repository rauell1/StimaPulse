"use client";

import { useState } from "react";
import type { BuildableSystem } from "@/domain/sizing";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { formatCurrencyAmount } from "@/lib/format";

function moneyMajor(amount: number, currency: string): string {
  const market = SUPPORTED_MARKETS.find((item) => item.currency === currency);
  return formatCurrencyAmount(amount, currency, market?.countryCode, 2);
}

function cleanCatalogSource(source: string | undefined): string {
  if (!source) return "SafariCharge Verified Catalog";
  if (source.includes("solar_sizing_calculator")) {
    return "SafariCharge Verified Equipment Catalog (Nairobi EPC Benchmark)";
  }
  return source.replace(/\.(xlsx|csv)$/i, "").replace(/[_-]/g, " ");
}

export function ProposalQuotationTable({ sizing, currency }: { sizing: BuildableSystem; currency: string }) {
  const [showItemized, setShowItemized] = useState(false);
  const { bom, cost } = sizing;
  const catalogSource = cleanCatalogSource(bom.source);

  return (
    <div className="proposal-quotation">
      <div className="proposal-quotation-controls no-print">
        <p className="proposal-quotation-note">
          Indicative component pricing from {catalogSource}
          {bom.effectiveFrom ? `, effective ${bom.effectiveFrom}` : ""}.
          All amounts in {currency}. Prices are estimates and require supplier confirmation before procurement.
        </p>
        <label className="proposal-itemized-toggle">
          <input 
            type="checkbox" 
            checked={showItemized} 
            onChange={(e) => setShowItemized(e.target.checked)} 
          />
          Show itemized breakdown
        </label>
      </div>
      <div className="data-table-wrap" tabIndex={0} aria-label="Scrollable quotation table">
        <table className="report-table proposal-bom-table">
          <caption className="visually-hidden">Indicative component and turnkey pricing in {currency}</caption>
          <thead>
            {showItemized ? (
              <tr>
                <th scope="col">Component</th>
                <th scope="col" className="num">Quantity</th>
                <th scope="col" className="num">Unit price ({currency})</th>
                <th scope="col" className="num">Amount ({currency})</th>
              </tr>
            ) : (
              <tr>
                <th scope="col">Scope / Cost Component</th>
                <th scope="col" className="num">Amount ({currency})</th>
              </tr>
            )}
          </thead>
          {showItemized && (
            <tbody>
              {bom.lineItems.map((item) => (
                <tr key={`${item.category}-${item.itemId}`}>
                  <th scope="row">
                    <small className="item-category">
                      {item.category.replace(/-/g, " ")}
                    </small>
                    <span className="item-name">{item.description}</span>
                    <small className="item-spec">{item.specification}</small>
                  </th>
                  <td className="num">{item.quantity} {item.unit}</td>
                  <td className="num">{moneyMajor(item.unitPrice, currency)}</td>
                  <td className="num"><strong>{moneyMajor(item.total, currency)}</strong></td>
                </tr>
              ))}
            </tbody>
          )}
          <tbody className="proposal-bom-footer-body">
            <tr>
              <th scope="row" colSpan={showItemized ? 3 : 1}>Equipment &amp; balance of system</th>
              <td className="num">{moneyMajor(cost.equipment + cost.bos, currency)}</td>
            </tr>
            <tr>
              <th scope="row" colSpan={showItemized ? 3 : 1}>
                Installation &amp; commissioning <span className="table-hint">(10% of equipment &amp; BOS)</span>
              </th>
              <td className="num">{moneyMajor(cost.installation, currency)}</td>
            </tr>
            <tr className="proposal-subtotal">
              <th scope="row" colSpan={showItemized ? 3 : 1}>Subtotal before VAT</th>
              <td className="num">{moneyMajor(cost.preVat, currency)}</td>
            </tr>
            <tr>
              <th scope="row" colSpan={showItemized ? 3 : 1}>VAT (16%)</th>
              <td className="num">{moneyMajor(cost.vat, currency)}</td>
            </tr>
            <tr className="proposal-bom-total">
              <th scope="row" colSpan={showItemized ? 3 : 1}>Total turnkey cost</th>
              <td className="num">{moneyMajor(cost.total, currency)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="report-note">
        Catalog review status: {bom.reviewStatus ?? "unreviewed"}. Prices are ex-works unless stated.
        A qualified installer must carry out a site survey and issue a final bill of quantities before any purchasing commitment.
      </p>
    </div>
  );
}
