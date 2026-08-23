"use client";

import type { BuildableSystem } from "@/domain/sizing";
import { formatCurrencyAmount, formatNumber } from "@/lib/format";

function formatCurrency(amount: number, currency: string): string {
  return currency
    ? formatCurrencyAmount(amount, currency)
    : formatNumber(amount, null, { maximumFractionDigits: 0 });
}

export function BomDetails({ sizing }: { sizing: BuildableSystem }) {
  const { cost, bom, cables, constraints, warnings } = sizing;

  const cableCircuits = [
    { name: "PV String Run", result: cables.pvString },
    { name: "DC Main Trunk", result: cables.dcMain },
    { name: "AC Output Feeder", result: cables.acOutput },
    ...(cables.battery
      ? [{ name: "Battery Interconnect", result: cables.battery }]
      : []),
  ];

  return (
    <div className="bom-details-container" style={{ display: "grid", gap: "20px", marginTop: "16px" }}>
      {/* 1. Itemized Equipment Table */}
      <div className="bom-section">
        <h4 style={{ margin: "0 0 10px 0", fontSize: "14px", fontWeight: 700, color: "var(--ink)" }}>
          1. Versioned Installer Bill of Materials
        </h4>
        <p style={{ margin: "0 0 10px", fontSize: "11px", color: "var(--muted)" }}>
          Catalog {bom.version} &middot; Source: {bom.source} &middot; Review: {bom.reviewStatus ?? "legacy-unreviewed"}
          {bom.effectiveFrom ? ` · Effective ${bom.effectiveFrom}` : ""}
        </p>
        <div style={{ overflowX: "auto", border: "1px solid var(--line)", borderRadius: "8px" }}>
          <table style={{ minWidth: "520px", width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
            <thead>
              <tr style={{ background: "#f0f3ee", borderBottom: "1px solid var(--line)" }}>
                <th style={{ padding: "8px 12px" }}>Category / Component</th>
                <th style={{ padding: "8px 12px" }}>Specification</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Qty / Unit</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Unit Price</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Total ({cost.currency})</th>
              </tr>
            </thead>
            <tbody>
              {bom.lineItems.map((item) => (
                <tr key={`${item.category}-${item.itemId}`} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "8px 12px", fontWeight: 600 }}>
                    <small style={{ display: "block", color: "var(--muted)", textTransform: "uppercase" }}>{item.category}</small>
                    {item.description}
                  </td>
                  <td style={{ padding: "8px 12px" }}>{item.specification}<small style={{ display: "block", color: "var(--muted)" }}>ID: {item.itemId} · {item.confidence}</small></td>
                  <td style={{ padding: "8px 12px", textAlign: "right" }}>{formatNumber(item.quantity)} {item.unit}</td>
                  <td style={{ padding: "8px 12px", textAlign: "right" }}>{formatCurrency(item.unitPrice, "")}</td>
                  <td style={{ padding: "8px 12px", textAlign: "right", fontWeight: 600 }}>{formatCurrency(item.total, "")}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background: "#fafbf8", fontWeight: 700 }}>
                <td style={{ padding: "10px 12px" }} colSpan={4}>BOM Subtotal before VAT</td>
                <td style={{ padding: "10px 12px", textAlign: "right" }}>{formatCurrency(bom.subtotal, cost.currency)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 2. CapEx Summary Breakdown */}
      <div className="bom-section">
        <h4 style={{ margin: "0 0 10px 0", fontSize: "14px", fontWeight: 700, color: "var(--ink)" }}>
          2. Turnkey Cost Breakdown ({cost.currency})
        </h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
          <div style={{ padding: "12px", border: "1px solid var(--line)", borderRadius: "8px", background: "#fff" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>Equipment</span>
            <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "4px", color: "var(--ink)" }}>{formatCurrency(cost.equipment, "")}</div>
          </div>
          <div style={{ padding: "12px", border: "1px solid var(--line)", borderRadius: "8px", background: "#fff" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>Balance of System (BOS)</span>
            <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "4px", color: "var(--ink)" }}>{formatCurrency(cost.bos, "")}</div>
          </div>
          <div style={{ padding: "12px", border: "1px solid var(--line)", borderRadius: "8px", background: "#fff" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>Installation &amp; Labour</span>
            <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "4px", color: "var(--ink)" }}>{formatCurrency(cost.installation, "")}</div>
          </div>
          <div style={{ padding: "12px", border: "1px solid var(--line)", borderRadius: "8px", background: "#fff" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>VAT Tax (16%)</span>
            <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "4px", color: "var(--ink)" }}>{formatCurrency(cost.vat, "")}</div>
          </div>
          <div style={{ padding: "12px", border: "1px solid var(--moss)", borderRadius: "8px", background: "#eef5f1" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, color: "var(--moss)", textTransform: "uppercase" }}>Total CapEx (Turnkey)</span>
            <div style={{ fontSize: "18px", fontWeight: 800, marginTop: "4px", color: "var(--moss)" }}>{formatCurrency(cost.total, cost.currency)}</div>
          </div>
        </div>
      </div>

      {/* 3. IEC 60364-5-52 Cable Sizing Schedule */}
      <div className="bom-section">
        <h4 style={{ margin: "0 0 10px 0", fontSize: "14px", fontWeight: 700, color: "var(--ink)" }}>
          3. IEC 60364-5-52 Cable Engineering Schedule
        </h4>
        <div style={{ overflowX: "auto", border: "1px solid var(--line)", borderRadius: "8px" }}>
          <table style={{ minWidth: "560px", width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left", whiteSpace: "nowrap" }}>
            <thead>
              <tr style={{ background: "#f0f3ee", borderBottom: "1px solid var(--line)" }}>
                <th style={{ padding: "8px 12px" }}>Circuit Segment</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Design Current</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Selected Conductor</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Parallel Runs</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Per-run / Derated Ampacity</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Voltage Drop</th>
                <th style={{ padding: "8px 12px", textAlign: "center" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {cableCircuits.map((item) => {
                const failed = !item.result.compliant;
                return (
                  <tr key={item.name} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "8px 12px", fontWeight: 600 }}>{item.name}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{item.result.designCurrentA} A</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{item.result.sizeMm2} mm² Cu</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{item.result.parallelRuns}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{item.result.currentPerRunA} A / {item.result.deratedAmpacityA} A</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>
                      {item.result.actualDropPct.toFixed(2)}% (Target: ≤{item.result.maxDropPct}%)
                    </td>
                    <td style={{ padding: "8px 12px", textAlign: "center" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 8px",
                          borderRadius: "99px",
                          fontSize: "10px",
                          fontWeight: 700,
                          background: failed ? "#fde8e8" : "#eef5f1",
                          color: failed ? "#a52d2d" : "var(--moss)",
                        }}
                      >
                        {failed ? "REVIEW NEEDED" : "PASSED CHECKS"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Engineering Constraints & Warnings */}
      <div className="bom-section" style={{ fontSize: "11px", lineHeight: "1.6" }}>
        <h4 style={{ margin: "0 0 6px 0", fontSize: "13px", fontWeight: 700, color: "var(--ink)" }}>
          Design Rationale &amp; Engineering Rules
        </h4>
        <ul style={{ margin: 0, paddingLeft: "18px", color: "var(--muted)" }}>
          {constraints.map((c) => (
            <li key={c}>{c}</li>
          ))}
          {warnings.map((w) => (
            <li key={w} style={{ color: "#7a5a14", fontWeight: 600 }}>
              {w}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
