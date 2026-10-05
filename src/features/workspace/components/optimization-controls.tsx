"use client";

import { useState } from "react";
import { balancedWeightRatio, DEFAULT_BALANCED_WEIGHTS, MAX_BALANCED_WEIGHT_RATIO, type BalancedWeights } from "@/domain/optimizer";

const OBJECTIVES = [
  { value: "balanced", label: "Balanced" },
  { value: "lowest-lifecycle-cost", label: "Lowest overall cost" },
  { value: "highest-resilience", label: "Most reliable power" },
  { value: "lowest-emissions", label: "Lowest emissions" },
] as const;

/**
 * Objective selector plus the balanced-objective weight tuning fields,
 * shown only while Balanced is selected. The inputs submit RATIOS to the
 * balanced defaults (1 = the original emphasis) through the surrounding
 * form; the action converts them back to the raw weights the engine
 * scores with before they land in the problem payload.
 */
export function OptimizationControls({
  initialObjective = "balanced",
  initialWeights = DEFAULT_BALANCED_WEIGHTS,
}: {
  initialObjective?: string;
  initialWeights?: BalancedWeights;
} = {}) {
  const [objective, setObjective] = useState<string>(initialObjective);
  // Bumping this key remounts the weight inputs, re-reading their
  // defaultValue so the reset button restores the original weights.
  const [resetKey, setResetKey] = useState(0);
  // A stored weight clamped at the raw cap can still exceed the ratio cap
  // (a lifecycle-cost weight clamped to 1e15 is a 1e15 ratio). The prefill
  // clamps at the ratio cap so the form never opens with an invalid value.
  const rawRatios = balancedWeightRatio(initialWeights);
  const ratios = {
    lifecycleCost: Math.min(rawRatios.lifecycleCost, MAX_BALANCED_WEIGHT_RATIO),
    renewableShortfall: Math.min(rawRatios.renewableShortfall, MAX_BALANCED_WEIGHT_RATIO),
    unserved: Math.min(rawRatios.unserved, MAX_BALANCED_WEIGHT_RATIO),
  };

  return (
    <>
      <label>
        What matters most?
        <select
          name="objective"
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
        >
          {OBJECTIVES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <small className="field-hint">
          Balanced considers cost, cleaner energy, and reliable power. Choose another goal if one matters most.
        </small>
      </label>
      {objective === "balanced" && (
        <details className="simple-disclosure">
          <summary>Adjust priorities (optional)</summary>
          <label>
            Cost priority
            <input
              key={`lifecycle-${resetKey}`}
              name="weightLifecycleCost"
              type="number"
              min="0"
              max={String(MAX_BALANCED_WEIGHT_RATIO)}
              step="0.1"
              defaultValue={ratios.lifecycleCost}
            />
            <small className="field-hint">Multiplier on lifecycle cost (1 = default).</small>
          </label>
          <label>
            Clean energy priority
            <input
              key={`renewable-${resetKey}`}
              name="weightRenewableShortfall"
              type="number"
              min="0"
              max={String(MAX_BALANCED_WEIGHT_RATIO)}
              step="0.1"
              defaultValue={ratios.renewableShortfall}
            />
            <small className="field-hint">Penalty per point of renewable shortfall (1 = default).</small>
          </label>
          <label>
            Reliable power priority
            <input
              key={`unserved-${resetKey}`}
              name="weightUnserved"
              type="number"
              min="0"
              max={String(MAX_BALANCED_WEIGHT_RATIO)}
              step="0.1"
              defaultValue={ratios.unserved}
            />
            <small className="field-hint">Penalty per kWh of unserved demand (1 = default).</small>
          </label>
          <p className="field-hint optimization-weights-note">
            Weights are relative to the balanced defaults: 1 = the original
            emphasis, 2 = twice the default. Each term is capped at
            {MAX_BALANCED_WEIGHT_RATIO}x; larger values are rejected.
          </p>
          <button
            type="button"
            className="optimization-reset"
            onClick={() => setResetKey((count) => count + 1)}
          >
            Reset to defaults
          </button>
        </details>
      )}
    </>
  );
}
