"use client";

import { useState } from "react";
import type { BuildableSystem } from "@/domain/sizing";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { formatCurrencyAmount } from "@/lib/format";

function moneyMajor(amount: number, currency: string): string {
  const market = SUPPORTED_MARKETS.find((item) => item.currency === currency);
  return formatCurrencyAmount(amount, currency, market?.countryCode, 2);
}

export function ProposalQuotationTable({ sizing, currency }: { sizing: BuildableSystem; currency: string }) {
  const [showItemized, setShowItemized] = useState(false);
  const { bom, cost } = sizing;

  return (
    <div className="proposal-quotation">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }} className="no-print">
        <p className="proposal-quotation-note" style={{ margin: 0 }}>
          Indicative component pricing from the SafariCharge catalog ({bom.source}, effective {bom.effectiveFrom ?? "see catalog"}).
          All amounts in {currency}. Prices are estimates and require supplier confirmation before procurement.
        </p>
        <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem", fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap" }}>
          <input 
            type="checkbox" 
            checked={showItemized} 
            onChange={(e) => setShowItemized(e.target.checked)} 
          />
          Show Itemized Breakdown
        </label>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="report-table proposal-bom-table">
          <thead>
            <tr>
              <th style={{ width: "auto" }}>Component</th>
              <th style={{ width: "80px", textAlign: "right" }}>Qty</th>
              <th style={{ width: "120px", textAlign: "right" }}>Unit price</th>
              <th style={{ width: "130px", textAlign: "right" }}>Amount</th>
            </tr>
          </thead>
          {showItemized && (
            <tbody>
              {bom.lineItems.map((item) => (
                <tr key={`${item.category}-${item.itemId}`}>
                  <td>
                    <small style={{ display: "block", color: "var(--muted)", textTransform: "uppercase", fontSize: "10px", letterSpacing: "0.5px", marginBottom: "2px" }}>
                      {item.category.replace(/-/g, " ")}
                    </small>
                    <strong>{item.description}</strong>
                    <br />
                    <small style={{ color: "#6d7f6a" }}>{item.specification}</small>
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{item.quantity} {item.unit}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{moneyMajor(item.unitPrice, currency)}</td>
                  <td style={{ textAlign: "right", fontWeight: 600, whiteSpace: "nowrap" }}>{moneyMajor(item.total, currency)}</td>
                </tr>
              ))}
            </tbody>
          )}
          <tbody className="proposal-bom-footer-body">
            <tr>
              <th colSpan={3}>Equipment &amp; balance of system</th>
              <td style={{ textAlign: "right", fontWeight: 700, paddingTop: "12px", whiteSpace: "nowrap" }}>{moneyMajor(cost.equipment + cost.bos, currency)}</td>
            </tr>
            <tr>
              <th colSpan={3}>Installation &amp; commissioning <span style={{ fontWeight: 400, color: "var(--muted)" }}>(10% of equipment &amp; BOS)</span></th>
              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{moneyMajor(cost.installation, currency)}</td>
            </tr>
            <tr style={{ borderBottom: "2px solid #cfd5cc" }}>
              <th colSpan={3} style={{ fontWeight: 700 }}>Sub-total before VAT</th>
              <td style={{ textAlign: "right", fontWeight: 700, whiteSpace: "nowrap" }}>{moneyMajor(cost.preVat, currency)}</td>
            </tr>
            <tr>
              <th colSpan={3}>VAT (16%)</th>
              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{moneyMajor(cost.vat, currency)}</td>
            </tr>
            <tr className="proposal-bom-total">
              <th colSpan={3} style={{ fontWeight: 800, fontSize: "15px" }}>Total turnkey cost</th>
              <td style={{ textAlign: "right", fontWeight: 800, fontSize: "15px", whiteSpace: "nowrap" }}>{moneyMajor(cost.total, currency)}</td>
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
