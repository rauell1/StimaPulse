"use client";

import { MONTH_NAMES } from "@/domain/solar-resource";
import { assessmentSummary, investmentVerdict, sensitivitySummary } from "@/domain/plain-language";
import type { BuildableSystem } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { formatCurrencyAmount } from "@/lib/format";
import { buildCalculationTrace } from "../../sheet-helpers";
import type { StudioRun } from "../../simulation";
import { resolveStudioCalculationState } from "../../state-machines";
import { DesignAssessmentCard } from "../design-assessment";
import { LoanCheck } from "../finance-checks";
import { Kpi } from "../kpi";
import { ScoreGauge } from "../results-visuals";
import { ContinueToAssessmentButton, SaveProjectButton } from "../save-project-button";
import { SensitivityTornado } from "../sensitivity-tornado";

interface Props {
  hudSized: boolean;
  sizing: BuildableSystem | null;
  sizingError: string | null;
  run: StudioRun | null;
  runError: string | null;
  running: boolean;
  draft: PlanDraft;
  liveDraft: PlanDraft | null;
  dailyKwh: number;
  peakKw: number;
  projectName: string;
  onNameChange: (name: string) => void;
  customerId?: string;
  existingScenarioId?: string;
  existingSiteId?: string;
  money: (minor: number) => string;
  onSwitchToSteps?: () => void;
  onOpenDrawingStep: () => void;
  onPinScenario?: () => void;
  pinnedCount?: number;
}

export function LiveResultColumn({
  hudSized,
  sizing,
  sizingError,
  run,
  runError,
  running,
  draft,
  liveDraft,
  dailyKwh,
  peakKw,
  projectName,
  onNameChange,
  customerId,
  existingScenarioId,
  existingSiteId,
  money,
  onSwitchToSteps,
  onOpenDrawingStep,
  onPinScenario,
  pinnedCount = 0,
}: Props) {
  const currency = sizing?.cost.currency ?? "KES";
  const moneyMajor = (amount: number) => formatCurrencyAmount(Math.round(amount), currency, "KE", 0);
  const f = run?.preview.financial ?? null;
  const verdict = f ? investmentVerdict(f, money) : null;
  const simWarnings = run?.preview.warnings.filter(w => w.severity !== "info") ?? [];
  const sizingWarnings = sizing?.warnings ?? [];
  const trace = sizing ? buildCalculationTrace(sizing, dailyKwh, peakKw, draft) : [];
  const months = run?.annual.months ?? [];
  const maxMonthEnergy =
    months.length > 0 ? Math.max(...months.map(m => Math.max(m.solarKwh, m.loadKwh)), 1) : 1;
  const calcMachine = resolveStudioCalculationState({
    hudSized,
    sizing,
    sizingError,
    run,
    runError,
    running,
    stale: false,
    canRun: Boolean(liveDraft),
  });

  return (
    <aside
      className="studio-sheet-results"
      aria-labelledby="sheet-live-result-title"
      aria-live="polite"
      aria-busy={running || undefined}
      data-machine-phase={calcMachine.phase}
    >
      <header className="studio-sheet-results-head">
        <div>
          <p className="studio-eyebrow">Updates as you type</p>
          <h3 id="sheet-live-result-title">Live result</h3>
        </div>
        <span
          className="studio-sheet-status-pill"
          data-state={calcMachine.pillState}
        >
          {calcMachine.badgeLabel}
        </span>
      </header>

      {!hudSized ? (
        <p className="studio-answer studio-answer-small">
          Enter how much power the site uses in Panel A to see the live system size, cost and payback.
        </p>
      ) : (
        <>
          {(sizingError || runError) && (
            <p className="studio-error" role="alert">
              {sizingError ?? runError}
            </p>
          )}

          {sizing && (
            <div className="studio-sheet-hero-card">
              <div className="studio-sheet-hero-main">
                <div>
                  <span className="studio-sheet-hero-kicker">Recommended solar array</span>
                  <strong className="studio-sheet-hero-big">
                    {sizing.pv.actualKwp.toFixed(1)} <small>kWp</small>
                  </strong>
                  <span className="studio-sheet-hero-sub">
                    {sizing.pv.panelCount} x {sizing.pv.panel.watts} W panels · ~{Math.ceil(sizing.pv.panelCount * 2.6)} m²
                  </span>
                </div>
                <div className="studio-sheet-hero-right">
                  <span className="studio-sheet-hero-kicker">Turnkey cost (inc. VAT)</span>
                  <strong className="studio-sheet-hero-cost">{moneyMajor(sizing.cost.total)}</strong>
                  <span className="studio-sheet-hero-sub">
                    {f
                      ? `${money(f.savingsYear1Minor)}/yr saved${f.simplePaybackYears !== null ? ` · ${f.simplePaybackYears.toFixed(1)} yr payback` : ""}`
                      : "Calculating annual savings..."}
                  </span>
                </div>
              </div>
              {months.length === 12 && (
                <div className="studio-sheet-mini-chart" aria-label="12-month solar generation profile">
                  <div className="studio-sheet-mini-bars" aria-hidden="true">
                    {months.map((m, i) => {
                      const pct = Math.max(12, Math.round((m.solarKwh / maxMonthEnergy) * 100));
                      return (
                        <span
                          key={i}
                          title={`${MONTH_NAMES[i]?.slice(0, 3)}: ${Math.round(m.solarKwh).toLocaleString("en-KE")} kWh solar vs ${Math.round(m.loadKwh).toLocaleString("en-KE")} kWh demand`}
                        >
                          <svg aria-hidden="true">
                            <rect x="0" y={`${100 - pct}%`} width="100%" height="100%" rx="2" />
                          </svg>
                        </span>
                      );
                    })}
                  </div>
                  <div className="studio-sheet-mini-caption">
                    <span>Jan to Dec solar yield ({Math.round(run?.annual.annual.solarKwh ?? 0).toLocaleString("en-KE")} kWh/yr)</span>
                    {run?.annual.annual.renewableFrac != null && (
                      <strong>{Math.round(run.annual.annual.renewableFrac * 100)}% solar share</strong>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {sizing && (
            <div className="studio-kpis studio-sheet-kpi-grid">
              <Kpi label="Solar array" value={`${sizing.pv.actualKwp.toFixed(1)} kWp (${sizing.pv.panelCount} panels)`} />
              <Kpi
                label="Battery storage"
                value={
                  sizing.battery.product
                    ? `${sizing.battery.nameplateKwh.toFixed(1)} kWh (${sizing.battery.usableKwh.toFixed(1)} kWh usable)`
                    : "None"
                }
              />
              <Kpi label="Inverter AC" value={`${sizing.inverter.acKw.toFixed(1)} kW (${sizing.inverter.units} x ${sizing.inverter.product.ratedAcKw} kW)`} />
              <Kpi label="Estimated cost" value={moneyMajor(sizing.cost.total)} />
              <Kpi
                label="Saving in year one"
                value={f ? money(f.savingsYear1Minor) : "Updating..."}
                tone={f ? (f.savingsYear1Minor > 0 ? "good" : "bad") : undefined}
              />
              <Kpi
                label="Pays back in"
                value={
                  !f
                    ? "Updating..."
                    : f.simplePaybackYears === null
                      ? "Over period"
                      : `${f.simplePaybackYears.toFixed(1)} years`
                }
              />
              <Kpi
                label="Lifetime value (NPV)"
                value={f ? money(f.npvMinor) : "Updating..."}
                tone={f ? (f.npvMinor >= 0 ? "good" : "bad") : undefined}
              />
              <Kpi
                label="Return (IRR)"
                value={!f || f.irrFrac === null ? "n/a" : `${(f.irrFrac * 100).toFixed(1)}%`}
              />
              <Kpi
                label="Cost per solar kWh (LCOE)"
                value={!f || f.lcoeMinorPerKwh === null ? "n/a" : money(f.lcoeMinorPerKwh)}
              />
              <Kpi
                label="Power from solar"
                value={
                  run?.annual.annual.renewableFrac != null
                    ? `${Math.round(run.annual.annual.renewableFrac * 100)}%`
                    : "n/a"
                }
              />
            </div>
          )}

          {verdict && (
            <section className="studio-verdict studio-sheet-verdict" data-tone={verdict.tone} aria-label="Investment verdict">
              <p className="studio-eyebrow">Estimate</p>
              <h4>{verdict.headline}</h4>
              <p>{verdict.detail}</p>
            </section>
          )}

          {run && draft.debtFractionPct > 0 && f && (
            <LoanCheck
              capexMinor={run.inputs.financial.capexMinor}
              savingsMinor={f.savingsYear1Minor}
              omMinor={run.inputs.financial.omPerYearMinor}
              debtPct={draft.debtFractionPct}
              ratePct={draft.loanInterestRatePct}
              years={draft.loanTermYears}
              money={money}
            />
          )}

          {run && (
            <section className="studio-plain-block studio-sheet-grade" aria-label="Design grade">
              <ScoreGauge score={run.assessment.score} grade={run.assessment.grade} />
              <div>
                <h4>Design grade {run.assessment.grade}</h4>
                <p>{assessmentSummary(run.assessment)}</p>

                <div className="studio-sheet-audit-list" aria-label="8,760-hour engineering audit scores">
                  {run.assessment.dimensions
                    .filter(d => d.score !== null)
                    .map(d => {
                      const tone = d.score! >= 70 ? "good" : d.score! >= 40 ? "warn" : "bad";
                      return (
                        <div key={d.id} className="studio-sheet-audit-item" data-tone={tone}>
                          <div className="studio-sheet-audit-top">
                            <span className="studio-sheet-audit-label">{d.label}</span>
                            <span className="studio-sheet-audit-badge">{d.score}/100</span>
                          </div>
                          <small className="studio-sheet-audit-evidence">{d.evidence}</small>
                        </div>
                      );
                    })}
                </div>

                <details className="studio-details">
                  <summary>See calculation formulas and scales</summary>
                  <div className="studio-details-body">
                    <DesignAssessmentCard assessment={run.assessment} />
                  </div>
                </details>
              </div>
            </section>
          )}

          {sizing?.battery.product && sizing.batteryPerformance && (
            <div className="studio-sheet-battery-checks">
              <h4>Battery autonomy and recharge</h4>
              <div className="studio-kpis">
                <Kpi
                  label="End-of-life autonomy"
                  value={
                    sizing.battery.backupHoursAtEndOfLife !== null
                      ? `${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} h`
                      : "n/a"
                  }
                  tone={sizing.batteryPerformance.autonomySufficient ? "good" : "bad"}
                />
                <Kpi
                  label="Discharge power"
                  value={`${sizing.battery.maxPowerKw.toFixed(1)} kW`}
                  tone={sizing.batteryPerformance.powerSufficient ? "good" : "bad"}
                />
                <Kpi
                  label="Solar recharge time"
                  value={
                    sizing.batteryPerformance.rechargeHours !== null
                      ? `${sizing.batteryPerformance.rechargeHours.toFixed(1)} h`
                      : sizing.batteryPerformance.rechargeStatus === "no-surplus"
                        ? "No daytime surplus"
                        : "n/a"
                  }
                  tone={
                    sizing.batteryPerformance.rechargeStatus === "sufficient"
                      ? "good"
                      : sizing.batteryPerformance.rechargeStatus === "insufficient" ||
                          sizing.batteryPerformance.rechargeStatus === "no-surplus"
                        ? "warn"
                        : undefined
                  }
                />
              </div>
            </div>
          )}

          {(sizingWarnings.length > 0 || simWarnings.length > 0) && (
            <div className="studio-sheet-warnings">
              <h4>Checks and cautions</h4>
              <ul className="studio-checks">
                {sizingWarnings.map((msg, idx) => (
                  <li key={`sz-${idx}`} data-status={msg.startsWith("Compatibility failed") ? "fail" : "warn"}>
                    <span className="studio-check-badge">
                      {msg.startsWith("Compatibility failed") ? "Fix" : "Check"}
                    </span>
                    <div>
                      <small>{msg}</small>
                    </div>
                  </li>
                ))}
                {simWarnings.map(w => (
                  <li key={w.code} data-status={w.severity === "error" ? "fail" : "warn"}>
                    <span className="studio-check-badge">{w.severity === "error" ? "Fix" : "Check"}</span>
                    <div>
                      <small>{w.message}</small>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {trace.length > 0 && (
            <details className="studio-details studio-sheet-method-details">
              <summary>The numbers, explained (step-by-step math)</summary>
              <ol className="studio-sheet-method-list studio-details-body">
                {trace.map(item => (
                  <li key={item.step}>
                    <div className="studio-sheet-method-head">
                      <span className="studio-sheet-method-step">{item.step}</span>
                      <strong>{item.title}</strong>
                      <span className="studio-sheet-method-result">{item.result}</span>
                    </div>
                    <code className="studio-sheet-method-formula">{item.formula}</code>
                    <small>{item.note}</small>
                  </li>
                ))}
              </ol>
            </details>
          )}

          {sizing && (
            <details className="studio-details">
              <summary>Cable sizing and sensitivity</summary>
              <div className="studio-stack studio-details-body">
                <table className="studio-table">
                  <thead>
                    <tr>
                      <th scope="col">Circuit</th>
                      <th scope="col">Cable</th>
                      <th scope="col">Drop</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>PV string ({draft.pvStringRunM} m)</td>
                      <td>{sizing.cables.pvString.sizeMm2} mm²</td>
                      <td>{sizing.cables.pvString.actualDropPct.toFixed(2)}%</td>
                    </tr>
                    <tr>
                      <td>DC main ({draft.dcMainRunM} m)</td>
                      <td>{sizing.cables.dcMain.sizeMm2} mm²</td>
                      <td>{sizing.cables.dcMain.actualDropPct.toFixed(2)}%</td>
                    </tr>
                    <tr>
                      <td>AC output ({draft.acRunM} m)</td>
                      <td>{sizing.cables.acOutput.sizeMm2} mm²</td>
                      <td>{sizing.cables.acOutput.actualDropPct.toFixed(2)}%</td>
                    </tr>
                    {sizing.cables.battery && (
                      <tr>
                        <td>Battery ({draft.batteryRunM} m)</td>
                        <td>{sizing.cables.battery.sizeMm2} mm²</td>
                        <td>{sizing.cables.battery.actualDropPct.toFixed(2)}%</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {run && (
                  <div>
                    <p className="studio-note">{sensitivitySummary(run.sensitivity, money)}</p>
                    <SensitivityTornado result={run.sensitivity} money={money} />
                  </div>
                )}

                {run && (
                  <button type="button" className="studio-button-quiet" onClick={onOpenDrawingStep}>
                    Open single-line diagram and supplier RFQ
                  </button>
                )}
              </div>
            </details>
          )}
        </>
      )}

      <div className="studio-sheet-result-actions">
        <SaveProjectButton
          draft={liveDraft}
          projectName={projectName}
          onNameChange={onNameChange}
          disabledReason={sizingError}
          customerId={customerId}
          existingScenarioId={existingScenarioId}
          existingSiteId={existingSiteId}
        />
        <ContinueToAssessmentButton
          draft={liveDraft}
          projectName={projectName}
          customerId={customerId}
          existingScenarioId={existingScenarioId}
          existingSiteId={existingSiteId}
        />
        {onPinScenario && sizing && (
          <button type="button" className="studio-button-quiet" onClick={onPinScenario}>
            + Pin to compare ({pinnedCount}/4)
          </button>
        )}
        {onSwitchToSteps && (
          <button type="button" className="studio-button-quiet" onClick={onSwitchToSteps}>
            Steps view
          </button>
        )}
      </div>
    </aside>
  );
}
