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

/** "252 module" reads as "252 modules"; short unit symbols such as m or kWh stay as they are. */
function quantityLabel(quantity: number, unit: string) {
  const plural = quantity !== 1 && /^[a-z]{3,}$/.test(unit) && !unit.endsWith("s");
  return `${formatNumber(quantity)} ${plural ? `${unit}s` : unit}`;
}

export function BomDetails({ sizing }: { sizing: BuildableSystem }) {
  const { cost, bom, cables, constraints } = sizing;
  // Compatibility results already have their own card above, so they are not repeated in the notes.
  const shownChecks = new Set((sizing.equipmentCompatibility ?? []).map(check => check.message));
  const warnings = sizing.warnings.filter(warning => !shownChecks.has(warning.replace(/^(Not assessed|Compatibility failed): /, "")));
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
    ["Total installed cost", cost.total],
  ] as const;

  return (
    <div className="bom-details-container">
      <BatteryPerformanceSummary sizing={sizing} />
      <EquipmentCompatibility sizing={sizing} />
      <section className="bom-section" aria-labelledby="bom-items-title">
        <h4 id="bom-items-title">1. Bill of materials</h4>
        <p className="bom-provenance">Indicative prices. Confirm with your supplier before buying.</p>
        <div className="data-table-wrap" tabIndex={0} aria-label="Scrollable bill of materials">
          <table className="data-table">
            <caption className="visually-hidden">Itemized equipment and pricing in {cost.currency}</caption>
            <thead>
              <tr>
                <th scope="col">Component</th>
                <th scope="col" className="num">Quantity</th>
                <th scope="col" className="num">Unit price</th>
                <th scope="col" className="num">Total ({cost.currency})</th>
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
                  <td className="num">{quantityLabel(item.quantity, item.unit)}</td>
                  <td className="num">{formatCurrency(item.unitPrice, "")}</td>
                  <td className="num"><strong>{formatCurrency(item.total, "")}</strong></td>
                </tr>
              ))}
              <tr className="table-total">
                <th scope="row" colSpan={3}>Subtotal before VAT</th>
                <td className="num">{formatCurrency(bom.subtotal, cost.currency)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="bom-section" aria-labelledby="cost-breakdown-title">
        <h4 id="cost-breakdown-title">2. Cost breakdown ({cost.currency})</h4>
        <dl className="cost-breakdown">
          {costItems.map(([label, amount]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{formatCurrency(amount, label === "Total installed cost" ? cost.currency : "")}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bom-section" aria-labelledby="cable-schedule-title">
        <h4 id="cable-schedule-title">3. Cable sizes</h4>
        {cableCircuits.some((item) => !item.result.compliant) ? (
          <>
            <div className="cable-alert-banner" role="alert">
              <strong>Review needed:</strong> {cableCircuits.filter((item) => !item.result.compliant).length} circuit{cableCircuits.filter((item) => !item.result.compliant).length === 1 ? " exceeds" : "s exceed"} allowable ampacity or voltage drop limits. Adjust conductor size or run count before installation.
            </div>
            <p className="bom-provenance">Sized to IEC 60364-5-52 for current and voltage drop.</p>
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
                            {failed ? "Review needed" : "Passed"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <p className="cable-pass-summary">
              All {cableCircuits.length} circuits meet IEC 60364-5-52 ampacity and voltage drop limits.
            </p>
            <details className="simple-disclosure compact-disclosure">
              <summary>{`Show cable engineering schedule (${cableCircuits.length} compliant runs)`}</summary>
              <p className="bom-provenance">Sized to IEC 60364-5-52 for current and voltage drop.</p>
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
                              {failed ? "Review needed" : "Passed"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </section>

      <section className="bom-section engineering-rules" aria-labelledby="engineering-rules-title">
        <h4 id="engineering-rules-title">4. Sizing notes and installer checks</h4>
        {warnings.length > 0 && (
          <div className="bom-warnings-block" role="alert">
            <h5 className="bom-warnings-title">{`Items needing installer confirmation (${warnings.length})`}</h5>
            <ul className="engineering-rules-checks">
              {warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          </div>
        )}
        {warnings.length === 0 && (
          <p className="bom-clean-pass">All standard catalog compatibility rules and sizing thresholds satisfied.</p>
        )}
        <details className="simple-disclosure compact-disclosure">
          <summary>{`Sizing constraints and assumptions (${constraints.length})`}</summary>
          <ul className="engineering-constraints-list">
            {constraints.map((constraint) => <li key={constraint}>{constraint}</li>)}
          </ul>
        </details>
      </section>
    </div>
  );
}
