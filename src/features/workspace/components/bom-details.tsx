"use client";

import { EquipmentCompatibility } from "./equipment-compatibility";
import { BatteryPerformanceSummary } from "./battery-performance";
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
    { name: "PV string run", result: cables.pvString },
    { name: "DC main trunk", result: cables.dcMain },
    { name: "AC output feeder", result: cables.acOutput },
    ...(cables.battery
      ? [{ name: "Battery interconnect", result: cables.battery }]
      : []),
  ];
  const costItems = [
    ["Equipment", cost.equipment],
    ["Balance of system", cost.bos],
    ["Installation and labour", cost.installation],
    ["VAT", cost.vat],
    ["Total turnkey CAPEX", cost.total],
  ] as const;

  return (
    <div className="bom-details-container">
      <BatteryPerformanceSummary sizing={sizing} />
      <EquipmentCompatibility sizing={sizing} />
      <section className="bom-section" aria-labelledby="bom-items-title">
        <h4 id="bom-items-title">1. Bill of materials</h4>
        <p className="bom-provenance"><small>
          Price list {bom.version} · Source: {bom.source} · Review: {(bom.reviewStatus ?? "legacy-unreviewed").replaceAll("-", " ")}
          {bom.effectiveFrom ? ` · Effective ${bom.effectiveFrom}` : ""}
        </small></p>
        <div className="data-table-wrap" tabIndex={0} aria-label="Scrollable bill of materials">
          <table className="data-table">
            <caption className="visually-hidden">Itemized equipment and pricing in {cost.currency}</caption>
            <thead>
              <tr>
                <th scope="col">Component</th>
                <th scope="col" className="num">Quantity</th>
                <th scope="col" className="num">Unit price</th>
                <th scope="col" className="num">Total ({cost.currency})</th>
                <th scope="col">Pricing evidence</th>
              </tr>
            </thead>
            <tbody>
              {bom.lineItems.map((item) => (
                <tr key={`${item.category}-${item.itemId}`}>
                  <th scope="row">
                    <span className="item-category">{item.category}</span>
                    <span className="item-name">{item.description}</span>
                    <span className="item-spec">{item.specification}</span>
                  </th>
                  <td className="num">{formatNumber(item.quantity)} {item.unit}</td>
                  <td className="num">{formatCurrency(item.unitPrice, "")}</td>
                  <td className="num"><strong>{formatCurrency(item.total, "")}</strong></td>
                  <td>{item.confidence}<br /><small>{item.source}<br />Effective: {item.effectiveFrom ?? bom.effectiveFrom ?? "Not recorded"}</small></td>
                </tr>
              ))}
              <tr className="table-total">
                <th scope="row" colSpan={4}>BOM subtotal before VAT</th>
                <td className="num">{formatCurrency(bom.subtotal, cost.currency)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="bom-section" aria-labelledby="cost-breakdown-title">
        <h4 id="cost-breakdown-title">2. Turnkey cost breakdown ({cost.currency})</h4>
        <dl className="cost-breakdown">
          {costItems.map(([label, amount]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{formatCurrency(amount, label === "Total turnkey CAPEX" ? cost.currency : "")}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bom-section" aria-labelledby="cable-schedule-title">
        <h4 id="cable-schedule-title">3. IEC 60364-5-52 cable engineering schedule</h4>
        <div className="data-table-wrap" tabIndex={0} aria-label="Scrollable cable engineering schedule">
          <table className="data-table">
            <caption className="visually-hidden">Cable sizing calculations and compliance status</caption>
            <thead>
              <tr>
                <th scope="col">Circuit segment</th>
                <th scope="col" className="num">Design current</th>
                <th scope="col" className="num">Conductor</th>
                <th scope="col" className="num">Runs</th>
                <th scope="col" className="num">Per-run / derated ampacity</th>
                <th scope="col" className="num">Voltage drop</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {cableCircuits.map((item) => {
                const failed = !item.result.compliant;
                return (
                  <tr key={item.name}>
                    <th scope="row">{item.name}</th>
                    <td className="num">{item.result.designCurrentA} A</td>
                    <td className="num">{item.result.sizeMm2} mm² Cu</td>
                    <td className="num">{item.result.parallelRuns}</td>
                    <td className="num">{item.result.currentPerRunA} A / {item.result.deratedAmpacityA} A</td>
                    <td className="num">{item.result.actualDropPct.toFixed(2)}% (limit {item.result.maxDropPct}%)</td>
                    <td>
                      <span className={`status-pill ${failed ? "warning" : "success"}`}>
                        {failed ? "Review needed" : "Checks passed"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bom-section engineering-rules" aria-labelledby="engineering-rules-title">
        <h4 id="engineering-rules-title">Design rationale and engineering rules</h4>
        <ul>
          {constraints.map((constraint) => <li key={constraint}>{constraint}</li>)}
          {warnings.map((warning) => <li className="warning" key={warning}>{warning}</li>)}
        </ul>
      </section>
    </div>
  );
}
