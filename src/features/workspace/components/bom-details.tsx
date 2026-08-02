"use client";

import type { BuildableSystem } from "@/domain/sizing";

function formatCurrency(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString("en", { maximumFractionDigits: 0 })}`;
}

export function BomDetails({ sizing }: { sizing: BuildableSystem }) {
  const { cost, pv, inverter, battery, cables, constraints, warnings } = sizing;

  const panelTotal = pv.panelCount * pv.panel.price;
  const inverterTotal = inverter.units * inverter.product.price;
  const batteryModuleTotal = battery.product ? battery.modules * battery.product.price : 0;
  const batteryBduTotal = battery.product ? battery.banks * battery.product.bduPrice : 0;
  const batteryTotal = batteryModuleTotal + batteryBduTotal;
  const equipmentTotal = panelTotal + inverterTotal + batteryTotal;

  const cableCircuits = [
    { name: "PV String Run", result: cables.pvString, targetDrop: 1.0 },
    { name: "DC Main Trunk", result: cables.dcMain, targetDrop: 1.0 },
    { name: "AC Output Feeder", result: cables.acOutput, targetDrop: 2.5 },
    ...(cables.battery
      ? [{ name: "Battery Interconnect", result: cables.battery, targetDrop: 1.0 }]
      : []),
  ];

  return (
    <div className="bom-details-container" style={{ display: "grid", gap: "20px", marginTop: "16px" }}>
      {/* 1. Itemized Equipment Table */}
      <div className="bom-section">
        <h4 style={{ margin: "0 0 10px 0", fontSize: "14px", fontWeight: 700, color: "var(--ink)" }}>
          1. Major Equipment Schedule
        </h4>
        <div style={{ overflowX: "auto", border: "1px solid var(--line)", borderRadius: "8px" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
            <thead>
              <tr style={{ background: "#f0f3ee", borderBottom: "1px solid var(--line)" }}>
                <th style={{ padding: "8px 12px" }}>Component</th>
                <th style={{ padding: "8px 12px" }}>Specification</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Qty</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Unit Price</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Total ({cost.currency})</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "8px 12px", fontWeight: 600 }}>Solar Modules</td>
                <td style={{ padding: "8px 12px" }}>{pv.panel.brand} {pv.panel.model} ({pv.panel.watts}W)</td>
                <td style={{ padding: "8px 12px", textAlign: "right" }}>{pv.panelCount}</td>
                <td style={{ padding: "8px 12px", textAlign: "right" }}>{formatCurrency(pv.panel.price, "")}</td>
                <td style={{ padding: "8px 12px", textAlign: "right", fontWeight: 600 }}>{formatCurrency(panelTotal, "")}</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "8px 12px", fontWeight: 600 }}>Inverter System</td>
                <td style={{ padding: "8px 12px" }}>{inverter.product.brand} {inverter.product.model} ({inverter.product.ratedAcKw}kW AC)</td>
                <td style={{ padding: "8px 12px", textAlign: "right" }}>{inverter.units}</td>
                <td style={{ padding: "8px 12px", textAlign: "right" }}>{formatCurrency(inverter.product.price, "")}</td>
                <td style={{ padding: "8px 12px", textAlign: "right", fontWeight: 600 }}>{formatCurrency(inverterTotal, "")}</td>
              </tr>
              {battery.product && battery.modules > 0 ? (
                <>
                  <tr style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "8px 12px", fontWeight: 600 }}>Battery Modules</td>
                    <td style={{ padding: "8px 12px" }}>{battery.product.brand} {battery.product.model} ({battery.product.moduleKwh}kWh)</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{battery.modules}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{formatCurrency(battery.product.price, "")}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right", fontWeight: 600 }}>{formatCurrency(batteryModuleTotal, "")}</td>
                  </tr>
                  {batteryBduTotal > 0 && (
                    <tr style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "8px 12px", fontWeight: 600 }}>Battery Disconnect Unit</td>
                      <td style={{ padding: "8px 12px" }}>HV Cabinet BDU Controller ({battery.banks} bank)</td>
                      <td style={{ padding: "8px 12px", textAlign: "right" }}>{battery.banks}</td>
                      <td style={{ padding: "8px 12px", textAlign: "right" }}>{formatCurrency(battery.product.bduPrice, "")}</td>
                      <td style={{ padding: "8px 12px", textAlign: "right", fontWeight: 600 }}>{formatCurrency(batteryBduTotal, "")}</td>
                    </tr>
                  )}
                </>
              ) : (
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "8px 12px", fontWeight: 600 }}>Battery Storage</td>
                  <td style={{ padding: "8px 12px", color: "var(--muted)" }} colSpan={4}>None configured for grid-tied architecture</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr style={{ background: "#fafbf8", fontWeight: 700 }}>
                <td style={{ padding: "10px 12px" }} colSpan={4}>Equipment Subtotal</td>
                <td style={{ padding: "10px 12px", textAlign: "right" }}>{formatCurrency(equipmentTotal, cost.currency)}</td>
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
            <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "4px", color: "var(--ink)" }}>{formatCurrency(equipmentTotal, "")}</div>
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
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
            <thead>
              <tr style={{ background: "#f0f3ee", borderBottom: "1px solid var(--line)" }}>
                <th style={{ padding: "8px 12px" }}>Circuit Segment</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Design Current</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Selected Conductor</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Parallel Runs</th>
                <th style={{ padding: "8px 12px", textAlign: "right" }}>Voltage Drop</th>
                <th style={{ padding: "8px 12px", textAlign: "center" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {cableCircuits.map((item) => {
                const isOver = item.result.actualDropPct > item.targetDrop;
                return (
                  <tr key={item.name} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "8px 12px", fontWeight: 600 }}>{item.name}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{item.result.designCurrentA} A</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{item.result.sizeMm2} mm² Cu</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>{item.result.parallelRuns}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right" }}>
                      {item.result.actualDropPct.toFixed(2)}% (Target: ≤{item.targetDrop}%)
                    </td>
                    <td style={{ padding: "8px 12px", textAlign: "center" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 8px",
                          borderRadius: "99px",
                          fontSize: "10px",
                          fontWeight: 700,
                          background: isOver ? "#fde8e8" : "#eef5f1",
                          color: isOver ? "#a52d2d" : "var(--moss)",
                        }}
                      >
                        {isOver ? "REVIEW NEEDED" : "PASSED IEC"}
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
