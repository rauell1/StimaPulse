"use client";

import { analyzeSizingSensitivityReport, type SizingCatalog } from "@/domain/sizing";
import { draftToSizingRequest, marketFor, type PlanDraft, resolveAutomaticDraft } from "@/features/workspace/plan-draft";
import { systemSummarySentence } from "@/features/workspace/system-summary";
import { localeForCountry } from "@/lib/format";
import { BatteryPerformanceSummary } from "./battery-performance";
import { EquipmentCompatibility } from "./equipment-compatibility";
import { useMemo } from "react";

export function RecommendationCard({ draft, catalog }: { draft: PlanDraft; catalog: SizingCatalog }) {
  // Sizing and the sensitivity cases are the heaviest work on this step;
  // recompute them only when the draft or catalog changes.
  const result = useMemo(() => {
    try {
      const sizing = resolveAutomaticDraft(draft, catalog).sizing;
      return { sizing, report: analyzeSizingSensitivityReport(draftToSizingRequest(draft), catalog), errorMessage: null };
    } catch (error) {
      return { sizing: null, report: null, errorMessage: error instanceof Error ? error.message : "Check the design inputs." };
    }
  }, [draft, catalog]);
  const { sizing, errorMessage } = result;
  if (!sizing || !result.report) {
    return <p className="auth-error" role="alert">A buildable recommendation is not available: {errorMessage}</p>;
  }
  const battery = sizing.battery.product
    ? `${sizing.battery.modules} x ${sizing.battery.product.model}`
    : "No battery required";
  const { cases: sensitivity, excluded: sensitivityExcluded } = result.report;
  const market = marketFor(draft.countryCode);
  const locale = localeForCountry(draft.countryCode);
  const cost = draft.autoCost && sizing.cost.total > 0
    ? { currency: sizing.cost.currency, amount: sizing.cost.total }
    : !draft.autoCost && draft.capexMajor > 0
      ? { currency: market.currency, amount: draft.capexMajor }
      : null;
  const checks = [...sizing.constraints, ...sizing.warnings];
  return (
    <section className="sizing-summary" aria-label="Automatic system recommendation">
      <div className="system-plain-summary">
        <p className="eyebrow">Suggested system</p>
        <p className="system-plain-sentence">
          {systemSummarySentence({
            solarKwp: sizing.pv.actualKwp,
            batteryKwh: sizing.battery.usableKwh,
            currency: cost?.currency ?? market.currency,
            cost: cost?.amount ?? null,
            locale,
          })}
        </p>
        <p className="field-hint">
          {cost ? (draft.autoCost ? "Budget price including VAT, from our equipment price list. " : "Using the cost you entered. ") : ""}
          {sizing.battery.backupHoursAtEndOfLife !== null ? `Backup lasts about ${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} hours, even when the battery is older. ` : ""}
          You can change anything in step 1 or below.
        </p>
        {sizing.warnings.length > 0 && (
          <p className="system-plain-checks">{sizing.warnings.length === 1 ? "1 equipment check" : `${sizing.warnings.length} equipment checks`} for your installer, listed under View details below.</p>
        )}
      </div>
      <details className="engineering-details system-details">
        <summary>View details: models, checks and sizing notes</summary>
        <div className="system-details-body">
          <div className="sim-section-head">
            <div>
              <p>Exact equipment from the catalog</p>
              <h3>{sizing.architecture} {sizing.phase} system</h3>
            </div>
            <span>{sizing.catalogVersion}</span>
          </div>
          <dl className="sizing-grid">
            <div><dt>Solar</dt><dd>{sizing.pv.panelCount} x {sizing.pv.panel.model}</dd><small>{sizing.pv.actualKwp.toFixed(1)} kWp</small></div>
            <div><dt>Inverter</dt><dd>{sizing.inverter.units} x {sizing.inverter.product.model}</dd><small>{sizing.inverter.acKw.toFixed(1)} kW AC</small></div>
            <div><dt>Battery</dt><dd>{battery}</dd><small>{sizing.battery.usableKwh.toFixed(1)} kWh usable</small></div>
            <div><dt>Available backup</dt><dd>{sizing.battery.backupHoursAtEndOfLife === null ? "Not requested" : `${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} hours`}</dd><small>At end-of-life capacity</small></div>
          </dl>
          <BatteryPerformanceSummary sizing={sizing} />
          <EquipmentCompatibility sizing={sizing} />
          {checks.length > 0 && (
            <>
              <h4>Sizing notes and checks</h4>
              <ul className="constraint-list">
                {sizing.constraints.map((c) => <li key={c}>{c}</li>)}
                {sizing.warnings.map((w) => <li key={w} className="sizing-warning">{w}</li>)}
              </ul>
            </>
          )}
          {sizing.recommendations.length > 0 && (
            <div className="recommendation-why">
              <h4>Why this recommendation</h4>
              {sizing.recommendations.map((item) => (
                <article key={item.title}>
                  <strong>{item.title}</strong>
                  <p>{item.why}</p>
                  <small>Binding basis: {item.bindingConstraint}. {item.confirmation}</small>
                </article>
              ))}
            </div>
          )}
          <details className="engineering-details engineering-details-spaced">
            <summary>Design sensitivities</summary>
            <div className="compare-table-wrap">
              <table className="report-table sens-table">
                <caption className="visually-hidden">System sizing sensitivity comparison</caption>
                <thead><tr><th scope="col">Scenario</th><th scope="col">PV</th><th scope="col">Inverter</th><th scope="col">Battery</th><th scope="col">Cost</th></tr></thead>
                <tbody>
                  {sensitivity.map((item) => (
                    <tr key={item.id}>
                      <td className="sens-case">{item.label}</td>
                      <td>{item.pvKwp.toFixed(1)} kWp</td>
                      <td>{item.inverterAcKw.toFixed(1)} kW</td>
                      <td>{item.batteryUsableKwh.toFixed(1)} kWh</td>
                      <td>{item.currency} {item.capex.toLocaleString("en")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sensitivityExcluded.length > 0 && (
              <ul className="sensitivity-exclusions">
                {sensitivityExcluded.map((item) => (
                  <li key={item.id}>
                    <strong>{item.label}</strong> not shown: {item.reason}
                  </li>
                ))}
              </ul>
            )}
          </details>
        </div>
      </details>
    </section>
  );
}

