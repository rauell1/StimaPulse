"use client";

import { useMemo } from "react";
import { runPreview } from "@/domain/engine";
import type { PreviewResult } from "@/domain/schema";
import { draftToPreviewInputs, marketFor, type PlanDraft } from "@/features/workspace/plan-draft";

/**
 * Live planning preview. Everything shown here is produced by the
 * deterministic browser engine and is explicitly non-authoritative.
 */

function formatMoney(minor: number, currency: string, exponent: number): string {
  const major = minor / 10 ** exponent;
  return `${currency} ${major.toLocaleString("en", { maximumFractionDigits: exponent > 0 ? 0 : 0 })}`;
}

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
          <text key={h} x={x(h)} y={height - 10} className="tick">{h}h</text>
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
      return { result: runPreview(draftToPreviewInputs(draft)), error: null };
    } catch (error) {
      return {
        result: null,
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
  const money = (minor: number) => formatMoney(minor, market.currency, market.minorUnitExponent);
  const noTariff = financial.baselineCostDayMinor === 0;

  return (
    <div className="preview-panel">
      <p className="preview-authority" role="note">
        Planning preview — non-authoritative · {metadata.engineName} v{metadata.engineVersion}
      </p>

      <Chart result={outcome.result} />

      <dl className="preview-kpis">
        <div><dt>Solar</dt><dd>{dispatch.solarKwhDay.toFixed(1)} kWh/day</dd></div>
        <div><dt>Demand</dt><dd>{(dispatch.loadKwhDay + dispatch.evKwhDay).toFixed(1)} kWh/day</dd></div>
        <div><dt>Grid import</dt><dd>{dispatch.gridImportKwhDay.toFixed(1)} kWh/day</dd></div>
        <div>
          <dt>Renewable share</dt>
          <dd>{dispatch.renewableFrac === null ? "—" : `${(dispatch.renewableFrac * 100).toFixed(0)}%`}</dd>
        </div>
        <div><dt>Battery SOC range</dt><dd>{(dispatch.minSocFrac * 100).toFixed(0)}–{(dispatch.maxSocFrac * 100).toFixed(0)}%</dd></div>
        {!noTariff && (
          <>
            <div><dt>Daily saving</dt><dd>{money(financial.savingsDayMinor)}</dd></div>
            <div><dt>NPV ({draft.analysisYears} yr)</dt><dd>{money(financial.npvMinor)}</dd></div>
            <div>
              <dt>Payback</dt>
              <dd>{financial.simplePaybackYears === null ? "no payback" : `${financial.simplePaybackYears.toFixed(1)} yr`}</dd>
            </div>
          </>
        )}
      </dl>

      {noTariff && (
        <p className="plan-step-note" role="note">
          Enter your tariff in the Grid &amp; tariff step to see financial
          outcomes — SafariCharge never assumes a price for your market.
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
    </div>
  );
}
