import { readOptimizationSnapshot } from "@/features/decision-platform/optimization-snapshot";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getOptimizationStudy, getSavedDesignMetrics } from "@/features/decision-platform/queries";
import { clampBalancedWeights, costSensitivityAnalysis, objectiveWeightings, DEFAULT_BALANCED_WEIGHTS, MAX_BALANCED_WEIGHT, type BalancedWeights } from "@/domain/optimizer";
import { marketFor } from "@/features/workspace/plan-draft";
import { formatMoneyMinor } from "@/lib/format";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { OptimizationRerunForm } from "@/features/workspace/components/optimization-rerun-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Optimization study" };

const OBJECTIVE_LABELS: Record<string, string> = {
  balanced: "Balanced",
  "lowest-lifecycle-cost": "Lowest lifecycle cost",
  "highest-resilience": "Highest resilience",
  "lowest-emissions": "Lowest emissions",
};

const WEIGHT_FIELD_LABELS: Record<keyof BalancedWeights, string> = {
  lifecycleCost: "lifecycle cost",
  renewableShortfall: "renewable shortfall",
  unserved: "unserved energy",
};

export default async function OptimizationStudyPage({
  params,
}: {
  params: Promise<{ studyId: string }>;
}) {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const { studyId } = await params;
  const result = await safeQuery("optimization study", () =>
    getOptimizationStudy(context.organization!.id, studyId),
  );
  if (!result.ok) return <DegradedNotice />;
  if (!result.data) notFound();

  const study = result.data;
  const market = marketFor(study.countryCode);
  const snapshot = (() => { try { return readOptimizationSnapshot(study.problem); } catch { return null; } })();
  const currency = snapshot?.execution.costCurrency ?? market.currency;
  const exponent = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? market.minorUnitExponent;
  const money = (minor: number) =>
    formatMoneyMinor(
      minor,
      currency,
      exponent,
      market.countryCode,
    );
  const objectiveLabel = OBJECTIVE_LABELS[study.objective] ?? study.objective;
  const candidates = study.candidates ?? [];
  const recommended =
    candidates.find((candidate) => candidate.feasible && candidate.rank === 1) ??
    null;
  const cost = study.problem?.cost;
  // Stored problems from before the cap existed may hold weights above it;
  // the score clamps them on parse, so display the same clamped values and
  // call out any change instead of showing a weight that never applied.
  const clampedWeights = study.problem?.weights
    ? clampBalancedWeights(study.problem.weights)
    : null;
  const savedDesign =
    study.status === "succeeded" && recommended
      ? await safeQuery("saved design metrics", () =>
          getSavedDesignMetrics(context.organization!.id, study.id),
        )
      : null;
  const saved = savedDesign?.ok ? savedDesign.data : null;
  const sensitivity =
    saved && study.problem
      ? costSensitivityAnalysis(saved.baseInputs, study.problem, candidates, 5)
      : null;

  return (
    <main>
      <Link className="text-link" href={`/workspace/decisions?section=optimize&scenario=${encodeURIComponent(study.scenarioId)}`}>Back to Compare system sizes</Link>
      <header className="ws-header">
        <p className="eyebrow"><span /> Compare system sizes</p>
        <h1>{objectiveLabel}</h1>
        <p className="ws-muted">
          {study.scenarioName} · requested{" "}
          {study.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
        </p>
      </header>

      {snapshot ? <p className="ws-muted">Cost source: {snapshot.execution.costSource}. Reviewed {snapshot.execution.costReviewedAt}. Currency: {currency}. Input reference: {snapshot.execution.inputHash}.</p>
        : <p role="alert">Historical study without verified input and cost provenance. Create a new study with reviewed costs before using these results for a decision.</p>}
      <p>
        <span className={`run-status run-${study.status}`}>{study.status}</span>
      </p>

      {study.status === "succeeded" && recommended ? (
        <>
          <section className="ws-card" aria-label="Recommended configuration">
            <p className="eyebrow">Recommendation</p>
            <h2>Recommended configuration</h2>
            <dl className="client-summary">
              <div><dt>Solar</dt><dd>{recommended.pvKwp} kWp</dd></div>
              <div><dt>Battery</dt><dd>{recommended.batteryKwh} kWh</dd></div>
              <div><dt>Inverter</dt><dd>{recommended.inverterKw} kW</dd></div>
              <div><dt>Upfront CAPEX</dt><dd>{money(recommended.capexMinor)}</dd></div>
              <div><dt>Lifecycle cost</dt><dd>{money(recommended.lifecycleCostMinor)}</dd></div>
              <div><dt>Renewable</dt><dd>{recommended.renewableFrac === null ? "-" : `${(recommended.renewableFrac * 100).toFixed(0)}%`}</dd></div>
              <div><dt>Unserved energy</dt><dd>{recommended.unservedKwh.toFixed(1)} kWh/yr</dd></div>
              {recommended.emissionsKg !== null && (
                <div><dt>Emissions</dt><dd>{recommended.emissionsKg.toFixed(0)} kg CO2/yr</dd></div>
              )}
            </dl>
            <p className="ws-muted">{recommended.explanation}</p>
          </section>

          {saved && recommended && (
            <section className="ws-card" aria-label="Current design vs recommendation">
              <p className="eyebrow">Compare</p>
              <h2>Current saved design vs recommendation</h2>
              <p className="ws-muted">
                The saved design is evaluated with the same unit costs and
                annual engine as the candidates, so the figures line up.
              </p>
              <div className="compare-table-wrap">
                <table className="compare-table study-compare">
                  <thead>
                    <tr>
                      <th scope="col">Metric</th>
                      <th scope="col">Current saved design</th>
                      <th scope="col">Recommended</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><th scope="row">Solar</th><td>{saved.evaluation.pvKwp} kWp</td><td>{recommended.pvKwp} kWp</td></tr>
                    <tr><th scope="row">Battery</th><td>{saved.evaluation.batteryKwh} kWh</td><td>{recommended.batteryKwh} kWh</td></tr>
                    <tr><th scope="row">Inverter</th><td>{saved.evaluation.inverterKw} kW</td><td>{recommended.inverterKw} kW</td></tr>
                    <tr><th scope="row">Upfront CAPEX</th><td>{money(saved.evaluation.capexMinor)}</td><td>{money(recommended.capexMinor)}</td></tr>
                    <tr><th scope="row">Lifecycle cost</th><td>{money(saved.evaluation.lifecycleCostMinor)}</td><td>{money(recommended.lifecycleCostMinor)}</td></tr>
                    <tr><th scope="row">Renewable</th><td>{saved.evaluation.renewableFrac === null ? "-" : `${(saved.evaluation.renewableFrac * 100).toFixed(0)}%`}</td><td>{recommended.renewableFrac === null ? "-" : `${(recommended.renewableFrac * 100).toFixed(0)}%`}</td></tr>
                    <tr><th scope="row">Unserved energy</th><td>{saved.evaluation.unservedKwh.toFixed(1)} kWh/yr</td><td>{recommended.unservedKwh.toFixed(1)} kWh/yr</td></tr>
                    <tr><th scope="row">Emissions</th><td>{saved.evaluation.emissionsKg === null ? "-" : `${saved.evaluation.emissionsKg.toFixed(0)} kg CO2/yr`}</td><td>{recommended.emissionsKg === null ? "-" : `${recommended.emissionsKg.toFixed(0)} kg CO2/yr`}</td></tr>
                  </tbody>
                </table>
              </div>
              {saved.evaluation.bindingConstraints.length > 0 ? (
                <p className="plan-step-note" role="note">
                  The current design violates the study constraints: {saved.evaluation.bindingConstraints.join(", ")}.
                </p>
              ) : recommended.lifecycleCostMinor < saved.evaluation.lifecycleCostMinor ? (
                <p className="plan-step-note" role="note">
                  The recommendation cuts lifecycle cost by {money(saved.evaluation.lifecycleCostMinor - recommended.lifecycleCostMinor)} over the current design.
                </p>
              ) : recommended.lifecycleCostMinor > saved.evaluation.lifecycleCostMinor ? (
                <p className="plan-step-note" role="note">
                  The current design is cheaper over its lifecycle than this recommendation.
                </p>
              ) : null}
            </section>
          )}

          {sensitivity && (
            <section className="ws-card" aria-label="Cost sensitivity">
              <p className="eyebrow">Sensitivity</p>
              <h2>How cheaper or dearer capital changes the winner</h2>
              <p className="ws-muted">
                The top feasible configurations re-ranked at ±20% unit costs.
                The renewable and resilience goals are not cost-scaled, so the
                balance between capital and those goals shifts with the cost level.
              </p>
              <div className="compare-table-wrap">
                <table className="compare-table study-sensitivity">
                  <thead>
                    <tr>
                      <th scope="col">Cost scenario</th>
                      <th scope="col">Solar</th>
                      <th scope="col">Battery</th>
                      <th scope="col">Inverter</th>
                      <th scope="col" className="num">CAPEX</th>
                      <th scope="col" className="num">Lifecycle cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sensitivity.map((scenario) => {
                      const top = scenario.rankings[0];
                      const changed =
                        top &&
                        (top.pvKwp !== recommended.pvKwp ||
                          top.batteryKwh !== recommended.batteryKwh ||
                          top.inverterKw !== recommended.inverterKw);
                      return (
                        <tr key={scenario.multiplier} className={scenario.multiplier === 1 ? "candidate-recommended" : undefined}>
                          <th scope="row">{scenario.label}{changed ? " · winner changed" : ""}</th>
                          {top ? (
                            <>
                              <td>{top.pvKwp} kWp</td>
                              <td>{top.batteryKwh} kWh</td>
                              <td>{top.inverterKw} kW</td>
                              <td className="num">{money(top.capexMinor)}</td>
                              <td className="num">{money(top.lifecycleCostMinor)}</td>
                            </>
                          ) : (
                            <td colSpan={5}>No feasible configuration at these costs.</td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {study.problem && (() => {
            const problem = study.problem!;
            const gridCount =
              problem.pvCandidatesKwp.length *
              problem.batteryCandidatesKwh.length *
              problem.inverterCandidatesKw.length;
            const constraints: Array<{ label: string; value: string }> = [];
            if (problem.maximumCapexMinor !== null) {
              constraints.push({ label: "Maximum CAPEX", value: money(problem.maximumCapexMinor) });
            }
            if (problem.minimumRenewableFrac !== null) {
              constraints.push({ label: "Minimum renewable share", value: `${(problem.minimumRenewableFrac * 100).toFixed(0)}%` });
            }
            if (problem.maximumUnservedKwh !== null) {
              constraints.push({ label: "Maximum unserved energy", value: `${problem.maximumUnservedKwh} kWh/yr` });
            }
            const weightLabel = (weight: number) =>
              weight === 1 ? "weight 1" : `weight ${weight.toExponential(0)}`;
            return (
              <section className="ws-card" aria-label="Search design">
                <p className="eyebrow">Search design</p>
                <h2>How this study searched</h2>
                <div className="study-search-grid">
                  <div>
                    <h3>Objective: {objectiveLabel}</h3>
                    <ul className="study-weightings">
                      {objectiveWeightings(problem.objective, clampedWeights?.weights ?? DEFAULT_BALANCED_WEIGHTS).map((component) => (
                        <li key={component.label}>
                          <strong>{component.label}</strong>
                          <span>{weightLabel(component.weight)}</span>
                          <p className="ws-muted">{component.note}</p>
                        </li>
                      ))}
                    </ul>
                    {clampedWeights && clampedWeights.changes.length > 0 && (
                      <p className="study-clamp-note" role="note">
                        Stored weights over the {MAX_BALANCED_WEIGHT.toExponential(0)} cap were
                        clamped for display:{" "}
                        {clampedWeights.changes
                          .map((change) =>
                            `${WEIGHT_FIELD_LABELS[change.field]} ${change.from.toExponential(0)} to ${change.to.toExponential(0)}`,
                          )
                          .join(", ")}
                        .
                      </p>
                    )}
                  </div>
                  <div>
                    <h3>Candidate grid</h3>
                    <p className="ws-muted">{gridCount} configurations searched.</p>
                    <ul className="study-grid-list">
                      <li><strong>Solar</strong>{problem.pvCandidatesKwp.map((value) => `${value} kWp`).join(" · ")}</li>
                      <li><strong>Battery</strong>{problem.batteryCandidatesKwh.map((value) => `${value} kWh`).join(" · ")}</li>
                      <li><strong>Inverter</strong>{problem.inverterCandidatesKw.map((value) => `${value} kW`).join(" · ")}</li>
                    </ul>
                    {constraints.length > 0 && (
                      <>
                        <h3>Constraints</h3>
                        <ul className="study-grid-list">
                          {constraints.map((constraint) => (
                            <li key={constraint.label}><strong>{constraint.label}</strong>{constraint.value}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                  <div>
                    <h3>Assumed unit costs</h3>
                    <dl className="client-summary">
                      <div><dt>Solar</dt><dd>{money(cost!.pvMinorPerKwp)} / kWp</dd></div>
                      <div><dt>Battery</dt><dd>{money(cost!.batteryMinorPerKwh)} / kWh</dd></div>
                      <div><dt>Inverter</dt><dd>{money(cost!.inverterMinorPerKw)} / kW</dd></div>
                      <div><dt>Fixed</dt><dd>{money(cost!.fixedMinor)}</dd></div>
                    </dl>
                  </div>
                </div>
              </section>
            );
          })()}

          <section className="ws-card" aria-label="All candidates">
            <p className="eyebrow">Search space</p>
            <h2>All evaluated configurations</h2>
            <div className="compare-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th scope="col">Rank</th>
                    <th scope="col">Solar</th>
                    <th scope="col">Battery</th>
                    <th scope="col">Inverter</th>
                    <th scope="col" className="num">CAPEX</th>
                    <th scope="col" className="num">Lifecycle cost</th>
                    <th scope="col" className="num">Renewable</th>
                    <th scope="col" className="num">Unserved kWh/yr</th>
                    <th scope="col">Feasible</th>
                  </tr>
                </thead>
                <tbody>
                  {candidates.map((candidate) => (
                    <tr key={candidate.id} className={candidate.rank === 1 && candidate.feasible ? "candidate-recommended" : undefined}>
                      <th scope="row">{candidate.rank}{candidate.rank === 1 && candidate.feasible ? " ★" : ""}</th>
                      <td>{candidate.pvKwp} kWp</td>
                      <td>{candidate.batteryKwh} kWh</td>
                      <td>{candidate.inverterKw} kW</td>
                      <td className="num">{money(candidate.capexMinor)}</td>
                      <td className="num">{money(candidate.lifecycleCostMinor)}</td>
                      <td className="num">{candidate.renewableFrac === null ? "-" : `${(candidate.renewableFrac * 100).toFixed(0)}%`}</td>
                      <td className="num">{candidate.unservedKwh.toFixed(1)}</td>
                      <td>{candidate.feasible ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {candidates.some((candidate) => !candidate.feasible) && (
              <p className="ws-muted">
                Infeasible candidates violate a constraint from the problem
                ({[...new Set(candidates.flatMap((c) => c.bindingConstraints))].join(", ")}).
              </p>
            )}
          </section>
        </>
      ) : study.status === "succeeded" ? (
        <section className="ws-card">
          <h2>No feasible configuration found.</h2>
          <p className="ws-muted">No candidate met every constraint in the search space.</p>
        </section>
      ) : study.status === "failed" ? (
        <section className="ws-card">
          <h2>This study failed.</h2>
          <p className="ws-muted">
            The run errored before completing. Adjust the objective or weights
            below and re-run it as a new study.
          </p>
        </section>
      ) : (
        <section className="ws-card">
          <h2>This study has not completed.</h2>
          <p className="ws-muted">
            Status is <strong>{study.status}</strong>. The recommended configuration appears here when the run finishes.
          </p>
        </section>
      )}

      {study.problem &&
        (study.status === "failed" ||
          (study.status === "succeeded" && recommended)) && (
          <section className="ws-card" aria-label="Re-run study">
            <p className="eyebrow">Re-run</p>
            <h2>Re-run with adjusted objective weights</h2>
            <p className="ws-muted">
              Creates a new study for {study.scenarioName} with the same
              candidate grid, constraints and unit costs - only the objective
              and balanced weights change, so the feasible set stays the same
              and the ranking among it can shift.
            </p>
            <OptimizationRerunForm
              studyId={study.id}
              objective={study.objective}
              weights={clampedWeights?.weights ?? DEFAULT_BALANCED_WEIGHTS}
            />
          </section>
        )}
    </main>
  );
}
