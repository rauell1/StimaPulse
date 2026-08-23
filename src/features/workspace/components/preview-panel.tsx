"use client";

import { useMemo } from "react";
import { runPreview } from "@/domain/engine";
import type { PreviewResult } from "@/domain/schema";
import { solarDisposition } from "@/domain/energy-insights";
import { shadingLossFrac } from "@/domain/shading";
import { draftToPreviewInputs, marketFor, resolveAutomaticDraft, type PlanDraft } from "@/features/workspace/plan-draft";
import { SolarProvenanceBadge } from "./solar-provenance-badge";
import { formatMoneyMinor } from "@/lib/format";

/**
 * Live planning preview. Everything shown here is produced by the
 * deterministic browser engine and is explicitly non-authoritative.
 */

function Chart({ result }: { result: PreviewResult }) {
  const width = 520;
  const height = 170;
  const maxKw = Math.max(
    1,
    ...result.hours.map((h) => Math.max(h.solarAcKw, h.loadKw + h.evKw)),
  );
  const x = (h: number) => (h / 23) * (width - 10) + 5;
  const yKw = (kw: number) => height - 25 - (kw / maxKw) * (height - 45);
  const ySoc = (frac: number) => height - 25 - frac * (height - 45);
  const line = (f: (h: (typeof result.hours)[number]) => number, yFn: (v: number) => number) =>
    result.hours.map((h) => `${x(h.hour)},${yFn(f(h))}`).join(" ");

  return (
    <figure className="preview-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="24-hour solar, demand, and battery state of charge from the planning preview">
        <line x1="5" y1={height - 25} x2={width - 5} y2={height - 25} className="axis" />
        <polyline className="chart-solar" points={line((h) => h.solarAcKw, yKw)} />
        <polyline className="chart-load" points={line((h) => h.loadKw + h.evKw, yKw)} />
        <polyline className="chart-soc" points={line((h) => h.socFrac, ySoc)} />
        {[0, 6, 12, 18, 23].map((h) => (
          <text 
            key={h} 
            x={x(h)} 
            y={height - 10} 
            className="tick"
            style={{ textAnchor: h === 0 ? "start" : h === 23 ? "end" : "middle" }}
          >
            {h}h
          </text>
        ))}
      </svg>
      <figcaption>
        <span className="key key-solar">Solar kW</span>
        <span className="key key-load">Demand kW</span>
        <span className="key key-soc">Battery SOC</span>
      </figcaption>
    </figure>
  );
}

export function PreviewPanel({ draft }: { draft: PlanDraft }) {
  const market = marketFor(draft.countryCode);

  const outcome = useMemo(() => {
    try {
      const resolved = resolveAutomaticDraft(draft);
      return {
        result: runPreview(draftToPreviewInputs(resolved.draft)),
        activeDraft: resolved.draft,
        sizing: resolved.sizing,
        error: null,
      };
    } catch (error) {
      return {
        result: null,
        activeDraft: null,
        sizing: null,
        error: error instanceof Error ? error.message : "Preview failed.",
      };
    }
  }, [draft]);

  if (outcome.error || !outcome.result) {
    return (
      <div className="preview-panel">
        <p className="auth-error" role="alert">
          The preview cannot run with these inputs: {outcome.error}
        </p>
      </div>
    );
  }

  const { dispatch, financial, warnings, metadata } = outcome.result;
  const activeDraft = outcome.activeDraft;
  const sizing = outcome.sizing;
  if (!activeDraft || !sizing) return null;
  const previewInputs = draftToPreviewInputs(activeDraft);
  const money = (minor: number) => formatMoneyMinor(minor, market.currency, market.minorUnitExponent, market.countryCode);
  const noTariff = financial.baselineCostDayMinor === 0;

  // LCOE: simple (undiscounted) total lifecycle cost / total lifetime solar kWh
  const capexMajor = activeDraft.autoCost && sizing.cost.total > 0
    ? sizing.cost.total
    : activeDraft.capexMajor;
  const years = activeDraft.analysisYears;
  const totalCostMajor = capexMajor + (activeDraft.omPerYearMajor * years) + activeDraft.batteryReplacementCostMajor;
  let totalSolarKwh = 0;
  for (let t = 1; t <= years; t++) totalSolarKwh += dispatch.solarKwhDay * 365 * Math.pow(1 - 0.005, t - 1);
  const lcoeMajor = capexMajor > 0 && totalSolarKwh > 0 ? totalCostMajor / totalSolarKwh : null;
  const lcoeMinor = lcoeMajor !== null ? Math.round(lcoeMajor * Math.pow(10, market.minorUnitExponent)) : null;
  const gridPriceMinor = activeDraft.offPeakPriceMajor > 0
    ? Math.round(activeDraft.offPeakPriceMajor * Math.pow(10, market.minorUnitExponent))
    : null;

  // ±10% solar yield sensitivity on simple payback
  const payback = financial.simplePaybackYears;
  const paybackCautious = payback !== null ? payback / 0.9 : null;
  const paybackFavourable = payback !== null ? payback / 1.1 : null;

  return (
    <div className="preview-panel">
      <p className="preview-authority" role="note">
        Planning preview | {metadata.engineName} v{metadata.engineVersion}
      </p>

      <p className="preview-provenance" role="note">
        Solar data: <SolarProvenanceBadge source={previewInputs.solarResource.source} />{" "}
        <span className="preview-provenance-source">{previewInputs.solarResource.source}</span>
      </p>
      {previewInputs.solarResource.shadeFactorByMonthHour && (
        <p className="preview-provenance" role="note">
          Rooftop shading reduces solar potential by{" "}
          {Math.round(
            shadingLossFrac(
              previewInputs.solarResource.shadeFactorByMonthHour,
              previewInputs.solarResource.monthlyPeakSunHours ?? [],
            ) * 100,
          )}
          % this year.
        </p>
      )}

      <section className="sizing-summary" aria-label="Recommended equipment">
        <div className="sim-section-head"><div><p>Buildable recommendation</p><h3>{sizing.pv.actualKwp.toFixed(1)} kWp solar with {sizing.inverter.acKw.toFixed(1)} kW inverter</h3></div><span>{sizing.architecture} {sizing.phase}</span></div>
        <dl className="sizing-grid"><div><dt>Panels</dt><dd>{sizing.pv.panelCount} x {sizing.pv.panel.model}</dd></div><div><dt>Inverter</dt><dd>{sizing.inverter.units} x {sizing.inverter.product.model}</dd></div><div><dt>Battery</dt><dd>{sizing.battery.product ? `${sizing.battery.modules} x ${sizing.battery.product.model}` : "Not required"}</dd></div><div><dt>End-of-life backup</dt><dd>{sizing.battery.backupHoursAtEndOfLife === null ? "Not requested" : `${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} hours`}</dd></div></dl>
      </section>

      <Chart result={outcome.result} />

      <dl className="preview-kpis">
        <div><dt>Solar</dt><dd>{dispatch.solarKwhDay.toFixed(1)} kWh/day</dd></div>
        <div><dt>Demand</dt><dd>{(dispatch.loadKwhDay + dispatch.evKwhDay).toFixed(1)} kWh/day</dd></div>
        <div><dt>Grid import</dt><dd>{dispatch.gridImportKwhDay.toFixed(1)} kWh/day</dd></div>
        <div>
          <dt>Renewable share</dt>
          <dd>{dispatch.renewableFrac === null ? "-" : `${(dispatch.renewableFrac * 100).toFixed(0)}%`}</dd>
        </div>
        <div>
          <dt>Self-consumption</dt>
          <dd>{dispatch.selfConsumptionFrac === null ? "-" : `${(dispatch.selfConsumptionFrac * 100).toFixed(0)}%`}</dd>
        </div>
        <div><dt>Battery SOC range</dt><dd>{(dispatch.minSocFrac * 100).toFixed(0)}-{(dispatch.maxSocFrac * 100).toFixed(0)}%</dd></div>
        <div><dt>Peak import (with battery)</dt><dd>{dispatch.peakImportKw.toFixed(1)} kW</dd></div>
        <div><dt>Peak shaved</dt><dd>{Math.max(0, dispatch.baselinePeakImportKw - dispatch.peakImportKw).toFixed(1)} kW</dd></div>
        {dispatch.demandChargeSavingMonthMinor > 0 && (
          <div><dt>Demand charge saved</dt><dd>{money(dispatch.demandChargeSavingMonthMinor)}/mo</dd></div>
        )}
        {!noTariff && (
          <>
            <div><dt>Daily saving</dt><dd>{money(financial.savingsDayMinor)}</dd></div>
            <div><dt>NPV ({activeDraft.analysisYears} yr)</dt><dd>{money(financial.npvMinor)}</dd></div>
            <div>
              <dt>Payback</dt>
              <dd>{financial.simplePaybackYears === null ? "no payback" : `${financial.simplePaybackYears.toFixed(1)} yr`}</dd>
            </div>
            <div><dt>Discounted payback</dt><dd>{financial.discountedPaybackYears === null ? "no payback" : `${financial.discountedPaybackYears.toFixed(1)} yr`}</dd></div>
            <div><dt>Lifetime saving</dt><dd>{money(financial.lifetimeSavingsMinor)}</dd></div>
          </>
        )}
        {lcoeMinor !== null && (
          <div style={{ gridColumn: "1 / -1", borderTop: "1px solid var(--line)", paddingTop: 10, marginTop: 4 }}>
            <dt>LCOE</dt>
            <dd>
              {money(lcoeMinor)}/kWh
              {gridPriceMinor !== null && (
                <span style={{ marginLeft: 8, fontSize: "0.85em", color: lcoeMinor < gridPriceMinor ? "var(--moss)" : "#a52d2d" }}>
                  {lcoeMinor < gridPriceMinor
                    ? `${money(gridPriceMinor - lcoeMinor)}/kWh below grid`
                    : `${money(lcoeMinor - gridPriceMinor)}/kWh above grid`}
                </span>
              )}
            </dd>
          </div>
        )}
        {payback !== null && (
          <div style={{ gridColumn: "1 / -1", fontSize: "0.82em", color: "var(--muted)", paddingTop: 6, display: "flex", gap: 20 }}>
            <span>±10% solar yield sensitivity:</span>
            <span>Cautious (-10%): <strong style={{ color: "var(--ink)" }}>{paybackCautious !== null ? `${paybackCautious.toFixed(1)} yr` : "n/a"}</strong></span>
            <span>Favourable (+10%): <strong style={{ color: "var(--ink)" }}>{paybackFavourable !== null ? `${paybackFavourable.toFixed(1)} yr` : "n/a"}</strong></span>
          </div>
        )}
      </dl>

      <SolarDispositionPanel
        result={outcome.result}
        exportLimitKw={previewInputs.grid.exportLimitKw}
        exportPriceMinor={previewInputs.tariff.exportPricePerKwhMinor}
        netting={previewInputs.tariff.netting}
        money={money}
      />

      {noTariff && (
        <p className="plan-step-note" role="note">
          Enter your tariff in the Grid &amp; tariff step to see financial
          outcomes. SafariCharge never assumes a price for your market.
        </p>
      )}

      {warnings.length > 0 && (
        <ul className="preview-warnings" aria-label="Validation warnings">
          {warnings.map((w) => (
            <li key={w.code} className={`sev-${w.severity}`}>
              {w.message}
            </li>
          ))}
        </ul>
      )}

      {sizing.warnings.length > 0 ? <ul className="preview-warnings" aria-label="Equipment checks">{sizing.warnings.map((warning) => <li key={warning} className="sev-warning">{warning}</li>)}</ul> : null}
    </div>
  );
}

function SolarDispositionPanel({
  result,
  exportLimitKw,
  exportPriceMinor,
  netting,
  money,
}: {
  result: PreviewResult;
  exportLimitKw?: number;
  exportPriceMinor: number | null;
  netting: "feed-in" | "net-metering";
  money: (minor: number) => string;
}) {
  const disposition = solarDisposition(result, exportLimitKw);
  const total = Math.max(disposition.generatedDcKwh, 1e-9);
  const share = (kwh: number) => `${((kwh / total) * 100).toFixed(0)}%`;
  const rows = [
    { label: "Used directly on site", kwh: disposition.usedDirectlyKwh },
    { label: "Stored in battery", kwh: disposition.batteryKwh },
    { label: "Exported to grid", kwh: disposition.exportedKwh },
    {
      label:
        disposition.exportLimitKw !== null
          ? `Curtailed by export cap (${disposition.exportLimitKw.toFixed(1)} kW)`
          : "Curtailed (export not allowed)",
      kwh: disposition.curtailedKwh,
    },
    { label: "Clipped by inverter", kwh: disposition.clippedKwh },
  ];
  const recommendations: string[] = [];
  const peakShavedKw = Math.max(
    0,
    result.dispatch.baselinePeakImportKw - result.dispatch.peakImportKw,
  );
  if (peakShavedKw > 0.05) {
    recommendations.push(
      result.dispatch.demandChargeSavingMonthMinor > 0
        ? `The battery shaves ${peakShavedKw.toFixed(1)} kW off peak import demand, saving ${money(result.dispatch.demandChargeSavingMonthMinor)} per month in demand charges (representative-day estimate).`
        : `The battery shaves ${peakShavedKw.toFixed(1)} kW off peak import demand - add a demand-charge rate to value it.`,
    );
  }
  if (disposition.curtailedKwh > 0.05 && disposition.exportLimitKw !== null) {
    recommendations.push(
      `${disposition.curtailedKwh.toFixed(1)} kWh/day is lost to the ${disposition.exportLimitKw.toFixed(1)} kW export cap - about ${Math.ceil(disposition.curtailedKwh / 0.9)} kWh of additional usable battery storage would absorb most of it.`,
    );
  }
  if (disposition.exportedKwh > 0.05 && exportPriceMinor !== null && exportPriceMinor > 0) {
    recommendations.push(
      netting === "net-metering"
        ? `${disposition.exportedKwh.toFixed(1)} kWh/day is exported and offsets imports within its time window (net metering), worth up to ${money(Math.round(disposition.exportedKwh * exportPriceMinor))}/day at the export rate.`
        : `${disposition.exportedKwh.toFixed(1)} kWh/day is exported at the feed-in rate, adding ${money(Math.round(disposition.exportedKwh * exportPriceMinor))}/day.`,
    );
  }
  if (disposition.clippedKwh > 0.02 * total) {
    recommendations.push(
      `Inverter clipping loses ${disposition.clippedKwh.toFixed(1)} kWh/day - a larger inverter (DC/AC around 1.3) would recover it.`,
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Solar output is fully used - no inverter clipping, export-cap, or peak-demand losses in this design.",
    );
  }
  return (
    <section className="solar-disposition" aria-label="Solar output disposition">
      <h4>Where the solar output goes</h4>
      <dl>
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>
              {row.kwh.toFixed(1)} kWh/day <span>({share(row.kwh)})</span>
            </dd>
          </div>
        ))}
      </dl>
      {recommendations.map((note) => (
        <p key={note} className="plan-step-note" role="note">{note}</p>
      ))}
    </section>
  );
}
