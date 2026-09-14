import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { projectCashflows } from "@/domain/project-cashflows";
import { yieldSensitivity } from "@/domain/yield-sensitivity";
import { formatMoneyMinor } from "@/lib/format";
import styles from "./proposal-summary.module.css";
export function ProposalSummary({
  inputs,
  outputs,
  currency,
  exponent,
}: {
  inputs: PreviewInputs;
  outputs: PreviewResult;
  currency: string;
  exponent: number;
}) {
  const money = (minor: number) =>
    formatMoneyMinor(
      Math.round(minor),
      currency,
      exponent,
      inputs.site.countryCode,
    );
  const rows = projectCashflows(
    outputs.financial.savingsDayMinor,
    inputs.financial,
    inputs.pv.degradationFracPerYear,
  );
  const scenarios = yieldSensitivity(inputs).map((s) =>
    s.factor === 1 ? { ...s, financial: outputs.financial } : s,
  );
  const sizing =
    inputs.engineeringSizing?.cost.currency === currency
      ? inputs.engineeringSizing
      : undefined;
  const categories = sizing
    ? ([
        ["Equipment", sizing.cost.equipment],
        ["Mounting, cabling and protection", sizing.cost.bos],
        ["Installation", sizing.cost.installation],
        ["VAT", sizing.cost.vat],
      ] as const)
    : [];
  const subtotal = categories.reduce((sum, [, v]) => sum + v, 0);
  const colours = ["#235c48", "#586e95", "#b27631", "#866493"];
  const warnings = sizing?.warnings ?? [];
  return (
    <section className={styles.summary}>
      <h2>Investment summary</h2>
      <dl className={styles.cards}>
        <div>
          <dt>Investment used in the model</dt>
          <dd>{money(inputs.financial.capexMinor)}</dd>
        </div>
        <div>
          <dt>Year-one net operating saving</dt>
          <dd>{money(rows[1]?.netMinor ?? 0)}</dd>
          <small>After operating costs and scheduled replacements</small>
        </div>
        <div>
          <dt>Undiscounted lifetime net cash flow</dt>
          <dd>{money(rows.at(-1)!.cumulativeMinor)}</dd>
          <small>Includes initial investment</small>
        </div>
        <div>
          <dt>IRR & Simple Payback</dt>
          <dd>
            {outputs.financial.irrFrac !== null
              ? `${(outputs.financial.irrFrac * 100).toFixed(1)}%`
              : "N/A"}{" "}
            /{" "}
            {outputs.financial.simplePaybackYears !== null
              ? `${outputs.financial.simplePaybackYears.toFixed(1)} yrs`
              : "N/A"}
          </dd>
          <small>
            {outputs.financial.lcoeMinorPerKwh !== null
              ? `LCOE: ${money(outputs.financial.lcoeMinorPerKwh)}/kWh`
              : "Bankable return metrics"}
          </small>
        </div>
      </dl>
      {(outputs.financial.co2AvoidedKgYear !== null && outputs.financial.co2AvoidedKgYear > 0) ||
      (outputs.financial.dieselDisplacedLitersYear !== null &&
        outputs.financial.dieselDisplacedLitersYear !== undefined &&
        outputs.financial.dieselDisplacedLitersYear > 0) ? (
        <div style={{ marginTop: "1.5rem" }}>
          <h3>Environmental & ESG impact</h3>
          <dl className={styles.cards}>
            {outputs.financial.co2AvoidedKgYear !== null && outputs.financial.co2AvoidedKgYear > 0 ? (
              <div>
                <dt>Avoided CO₂ emissions</dt>
                <dd>{(outputs.financial.co2AvoidedKgYear / 1000).toFixed(1)} t CO₂/yr</dd>
                <small>Direct Scope 1 & 2 clean energy displacement</small>
              </div>
            ) : null}
            {outputs.financial.dieselDisplacedLitersYear !== null &&
            outputs.financial.dieselDisplacedLitersYear !== undefined &&
            outputs.financial.dieselDisplacedLitersYear > 0 ? (
              <div>
                <dt>Displaced diesel fuel</dt>
                <dd>{outputs.financial.dieselDisplacedLitersYear.toLocaleString()} L/yr</dd>
                <small>Generator displacement during grid outages</small>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}

      {sizing ? (
        <>
          <h3>What the installation costs</h3>
          <div
            className={styles.bar}
            role="img"
            aria-label="Installation cost composition. Exact amounts are listed below."
          >
            {categories.map(([label, value], i) => (
              <span
                key={label}
                style={{
                  width: `${subtotal > 0 ? (Math.max(0, value) / subtotal) * 100 : 0}%`,
                  background: colours[i],
                }}
              />
            ))}
          </div>
          <div className={styles.scroll}>
            <table className="report-table">
              <caption>
                Catalog estimate in {currency}; values include the selected
                design only
              </caption>
              <tbody>
                {categories.map(([label, value], i) => (
                  <tr key={label}>
                    <th>
                      <span
                        className={styles.key}
                        style={{ background: colours[i] }}
                      />
                      {label}
                    </th>
                    <td>{money(value * 10 ** exponent)}</td>
                  </tr>
                ))}
                <tr>
                  <th>Total estimate</th>
                  <td>{money(sizing.cost.total * 10 ** exponent)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {Math.abs(subtotal - sizing.cost.total) > 0.01 ? (
            <p className={styles.warning}>
              Cost categories do not reconcile with the stored total. Re-run and
              review the quotation.
            </p>
          ) : null}
          {Math.abs(
            inputs.financial.capexMinor - sizing.cost.total * 10 ** exponent,
          ) > 1 ? (
            <p className={styles.warning}>
              The investment entered for finance differs from the catalog
              estimate. Confirm the intended commercial basis before issuing
              this proposal.
            </p>
          ) : null}
          <p>
            Equipment is{" "}
            {sizing.cost.preVat > 0
              ? ((sizing.cost.equipment / sizing.cost.preVat) * 100).toFixed(0)
              : "N/A"}
            % of the pre-tax estimate.{" "}
            {inputs.pv.dcKwp > 0
              ? `Installed cost: ${money((sizing.cost.total * 10 ** exponent) / inputs.pv.dcKwp)} per kWp.`
              : "Cost per kWp is unavailable without PV capacity."}
          </p>
          <details className={styles.details}>
            <summary>Quotation checks and source</summary>
            <p>
              {sizing.bom.source}. Catalog version {sizing.catalogVersion}.
            </p>
            {warnings.length ? (
              <ul>
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            ) : (
              <p>
                No stored sizing warnings. Final supplier pricing and site
                conditions still need confirmation.
              </p>
            )}
            <p>
              Allowances, estimated rates and optional items must be checked
              against the itemized quotation. Equipment share is a review aid,
              not a universal acceptance threshold.
            </p>
          </details>
        </>
      ) : null}
      <h3>If solar conditions change</h3>
      <div className={styles.scroll}>
        <table className="report-table">
          <caption>
            Solar-resource sensitivity with equipment and commercial assumptions
            held fixed
          </caption>
          <thead>
            <tr>
              <th>Case</th>
              <th>Solar resource</th>
              <th>Year-one gross saving</th>
              <th>Cost recovery</th>
              <th>NPV</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s) => (
              <tr key={s.label}>
                <th>{s.label}</th>
                <td>{Math.round(s.factor * 100)}% of base</td>
                <td>
                  {s.financial
                    ? money(s.financial.savingsYear1Minor)
                    : "Outside model range"}
                </td>
                <td>
                  {s.financial?.simplePaybackYears !== null &&
                  s.financial?.simplePaybackYears !== undefined
                    ? `${s.financial.simplePaybackYears.toFixed(1)} years`
                    : "Not reached / unavailable"}
                </td>
                <td>
                  {s.financial ? money(s.financial.npvMinor) : "Unavailable"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="report-note">
        Each case reruns dispatch and finance, including export restrictions,
        battery limits, maintenance and replacements. These are sensitivities,
        not P50/P90 probabilities. Cost recovery is the first interpolated
        crossing of cumulative cash flow; a later replacement can reduce the
        balance again.
      </p>
      <details className={styles.details}>
        <summary>Year-by-year cash flow and assumptions</summary>
        <p>
          Analysis: {inputs.financial.analysisYears} years. Discount rate:{" "}
          {(inputs.financial.discountRateFrac * 100).toFixed(1)}%. Tariff
          escalation:{" "}
          {(inputs.financial.tariffEscalationFracPerYear * 100).toFixed(1)}%. PV
          degradation: {(inputs.pv.degradationFracPerYear * 100).toFixed(1)}%.
          Operating-cost escalation:{" "}
          {(inputs.financial.omEscalationFracPerYear * 100).toFixed(1)}%.
        </p>
        <p>
          Include insurance and recurring compliance costs in the annual
          operating-cost input where applicable. No unentered expense is
          assumed. These are project cash flows before financing and tax; they
          are not equity returns or loan affordability estimates.
        </p>
        <div className={styles.scroll}>
          <table className="report-table">
            <thead>
              <tr>
                <th>Year</th>
                <th>Gross saving</th>
                <th>Operating costs</th>
                <th>Replacements</th>
                <th>Net cash flow</th>
                <th>Cumulative</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.year}>
                  <th>{r.year}</th>
                  <td>{money(r.grossSavingMinor)}</td>
                  <td>{money(r.operatingCostMinor)}</td>
                  <td>{money(r.replacementMinor)}</td>
                  <td>{money(r.netMinor)}</td>
                  <td>{money(r.cumulativeMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
