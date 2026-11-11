"use client";

import { MONTH_NAMES } from "@/domain/solar-resource";
import { assessmentSummary, investmentVerdict } from "@/domain/plain-language";
import type { BuildableSystem } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { formatCurrencyAmount } from "@/lib/format";
import { buildCalculationTrace } from "../../sheet-helpers";
import type { StudioRun } from "../../simulation";
import { resolveStudioCalculationState } from "../../state-machines";
import { DesignAssessmentCard } from "../design-assessment";
import { LoanCheck } from "../finance-checks";
import { ScoreGauge } from "../results-visuals";
import { SaveProjectButton } from "../save-project-button";

interface Props {
  hudSized: boolean;
  sizing: BuildableSystem | null;
  sizingError: string | null;
  run: StudioRun | null;
  runError: string | null;
  running: boolean;
  /** True while the money and energy figures belong to older inputs. */
  stale?: boolean;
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
  stale = false,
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
    stale,
    canRun: Boolean(liveDraft),
  });
  // Sizing updates instantly; the year's simulation follows a moment later.
  // Until it does, the money and energy figures describe the previous inputs.
  const figuresPending = running || stale;

  const dcAcRatio = sizing
    ? sizing.pv.dcAcRatio || (sizing.inverter.acKw > 0 ? sizing.pv.actualKwp / sizing.inverter.acKw : 1)
    : 1;
  // A rule of thumb from the ratio alone; the hourly simulation is the evidence.
  const dcAc: { tone?: "warn"; note: string } =
    dcAcRatio > 1.4
      ? { tone: "warn", note: "high, expect midday clipping" }
      : dcAcRatio >= 1.2
        ? { note: "typical" }
        : { note: "inverter has headroom" };

  // Checks the catalogue could not assess are routine installer confirmations,
  // not problems with this design, so they stay out of the way of real cautions.
  const isRoutine = (message: string) => /^Not assessed:/i.test(message) || /datasheet/i.test(message);
  const cautions = sizingWarnings.filter(message => !isRoutine(message));
  const confirmations = sizingWarnings.filter(isRoutine);
  const scored = run?.assessment.dimensions.filter(d => d.score !== null) ?? [];
  const weakDimensions = scored.filter(d => d.score! < 70);
  const strongDimensions = scored.filter(d => d.score! >= 70);
  const auditItem = (d: (typeof scored)[number]) => {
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
  };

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
          Enter how much power the site uses in Stage 1 to see the live system size, cost and payback.
        </p>
      ) : (
        <>
          {(sizingError || runError) && (
            <p className="studio-error" role="alert">
              {sizingError ?? runError}
            </p>
          )}

          {verdict && (
            <section
              className="studio-verdict studio-sheet-verdict"
              data-tone={verdict.tone}
              data-pending={figuresPending || undefined}
              aria-label="Investment verdict"
            >
              <p className="studio-eyebrow">Estimate</p>
              <h4>{verdict.headline}</h4>
              <p>{verdict.detail}</p>
            </section>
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
                  <span className="studio-sheet-hero-sub">Equipment, installation and VAT</span>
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
            <div className="studio-sheet-facts">
              <section aria-labelledby="sheet-facts-money" data-pending={figuresPending || undefined}>
                <h4 id="sheet-facts-money">Money</h4>
                <dl>
                  <Fact
                    label="Saving in year one"
                    value={f ? money(f.savingsYear1Minor) : "Updating..."}
                    tone={f ? (f.savingsYear1Minor > 0 ? "good" : "bad") : undefined}
                  />
                  <Fact
                    label="Pays back in"
                    value={!f ? "Updating..." : f.simplePaybackYears === null ? "Not within the period" : `${f.simplePaybackYears.toFixed(1)} years`}
                    tone={f && f.simplePaybackYears === null ? "bad" : undefined}
                  />
                  <Fact
                    label="Lifetime value (NPV)"
                    value={f ? money(f.npvMinor) : "Updating..."}
                    tone={f ? (f.npvMinor >= 0 ? "good" : "bad") : undefined}
                  />
                  <Fact label="Return (IRR)" value={!f || f.irrFrac === null ? "n/a" : `${(f.irrFrac * 100).toFixed(1)}%`} />
                  <Fact label="Cost per solar kWh (LCOE)" value={!f || f.lcoeMinorPerKwh === null ? "n/a" : money(f.lcoeMinorPerKwh)} />
                </dl>
              </section>
              <section aria-labelledby="sheet-facts-system">
                <h4 id="sheet-facts-system">System</h4>
                <dl>
                  <Fact
                    label="Battery"
                    value={sizing.battery.product ? `${sizing.battery.nameplateKwh.toFixed(1)} kWh` : "None"}
                    note={sizing.battery.product ? `${sizing.battery.usableKwh.toFixed(1)} kWh usable` : undefined}
                  />
                  <Fact
                    label="Inverter"
                    value={`${sizing.inverter.acKw.toFixed(1)} kW`}
                    note={`${sizing.inverter.units} x ${sizing.inverter.product.ratedAcKw} kW`}
                  />
                  <Fact label="Panels to inverter (DC/AC)" value={dcAcRatio.toFixed(2)} note={dcAc.note} tone={dcAc.tone} />
                  <Fact
                    label="Power from solar"
                    value={run?.annual.annual.renewableFrac != null ? `${Math.round(run.annual.annual.renewableFrac * 100)}%` : "n/a"}
                    pending={figuresPending}
                  />
                  {sizing.battery.product && sizing.batteryPerformance && (
                    <>
                      <Fact
                        label="Backup at end of battery life"
                        value={sizing.battery.backupHoursAtEndOfLife !== null ? `${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} h` : "n/a"}
                        tone={sizing.batteryPerformance.autonomySufficient ? "good" : "bad"}
                      />
                      <Fact
                        label="Battery discharge power"
                        value={`${sizing.battery.maxPowerKw.toFixed(1)} kW`}
                        tone={sizing.batteryPerformance.powerSufficient ? "good" : "bad"}
                      />
                      <Fact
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
                    </>
                  )}
                </dl>
              </section>
            </div>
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

          {(cautions.length > 0 || simWarnings.length > 0) && (
            <div className="studio-sheet-warnings">
              <h4>Checks and cautions</h4>
              <ul className="studio-checks">
                {cautions.map((msg, idx) => (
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

          {run && (
            <section className="studio-sheet-grade" aria-label="Design grade" data-pending={figuresPending || undefined}>
              <div className="studio-sheet-grade-header">
                <ScoreGauge score={run.assessment.score} grade={run.assessment.grade} />
                <div className="studio-sheet-grade-meta">
                  <span className="studio-eyebrow">Engineering audit</span>
                  <h4>Design grade {run.assessment.grade}</h4>
                  <span className="studio-sheet-grade-score">{run.assessment.score} / 100</span>
                </div>
              </div>

              <p className="studio-sheet-grade-summary">{assessmentSummary(run.assessment)}</p>

              {weakDimensions.length > 0 && (
                <div className="studio-sheet-audit-list" aria-label="Scores that pull the grade down">
                  {weakDimensions.map(auditItem)}
                </div>
              )}

              <details className="studio-details">
                <summary>
                  {strongDimensions.length > 0
                    ? `${strongDimensions.length} strong ${strongDimensions.length === 1 ? "score" : "scores"}, and how each is calculated`
                    : "How each score is calculated"}
                </summary>
                <div className="studio-details-body">
                  {strongDimensions.length > 0 && (
                    <div className="studio-sheet-audit-list" aria-label="Strong scores">
                      {strongDimensions.map(auditItem)}
                    </div>
                  )}
                  <DesignAssessmentCard assessment={run.assessment} />
                </div>
              </details>
            </section>
          )}

          {confirmations.length > 0 && (
            <details className="studio-details studio-sheet-confirmations">
              <summary>
                {confirmations.length} {confirmations.length === 1 ? "item" : "items"} to confirm with the installer
              </summary>
              <ul className="studio-details-body">
                {confirmations.map((msg, idx) => (
                  <li key={idx}>{msg.replace(/^Not assessed:\s*/i, "")}</li>
                ))}
              </ul>
            </details>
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
        <div className="studio-sheet-result-secondary">
          {onPinScenario && sizing && (
            <button type="button" className="studio-button-quiet" onClick={onPinScenario}>
              Pin to compare ({pinnedCount}/4)
            </button>
          )}
          {run && (
            <button
              type="button"
              className="studio-button-quiet"
              onClick={() => window.dispatchEvent(new CustomEvent("safari-ai-ask"))}
            >
              Ask the AI
            </button>
          )}
        </div>
        {run && (
          <button type="button" className="studio-sheet-result-link" onClick={onOpenDrawingStep}>
            Open the hourly simulation and wiring diagram
          </button>
        )}
      </div>
    </aside>
  );
}

/** One labelled figure in a compact row: the label on the left, the value on the right. */
function Fact({
  label,
  value,
  note,
  tone,
  pending,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "good" | "warn" | "bad";
  pending?: boolean;
}) {
  return (
    <div className="studio-sheet-fact" data-tone={tone} data-pending={pending || undefined}>
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}
