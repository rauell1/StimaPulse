"use client";

import { useState } from "react";
import { PLAN_STEPS } from "@/features/workspace/plan-steps";

/**
 * Guided-plan shell. Navigation is real; data entry and the preview engine
 * attach in Phase 3 — until then each step honestly describes what it will
 * collect instead of rendering dead inputs or fake results.
 */
export function PlanStepper() {
  const [index, setIndex] = useState(0);
  const step = PLAN_STEPS[index];

  return (
    <div className="plan-shell">
      <nav aria-label="Plan steps">
        <ol className="plan-steps">
          {PLAN_STEPS.map((s, i) => (
            <li key={s.slug}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-current={i === index ? "step" : undefined}
                className={i === index ? "active" : undefined}
              >
                <span>{String(i + 1).padStart(2, "0")}</span> {s.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className="plan-step-panel" aria-live="polite">
        <p className="eyebrow">
          <span /> Step {index + 1} of {PLAN_STEPS.length}
        </p>
        <h2>{step.title}</h2>
        <p className="ws-muted">{step.summary}</p>
        <h3>This step will capture</h3>
        <ul>
          {step.collects.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="plan-step-note" role="note">
          Data entry and the deterministic planning preview arrive with the
          calculation engine milestone. Nothing on this screen is a
          calculated result.
        </p>
        <div className="plan-step-nav">
          <button
            type="button"
            className="oauth-button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
          >
            ← Back
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() =>
              setIndex((i) => Math.min(PLAN_STEPS.length - 1, i + 1))
            }
            disabled={index === PLAN_STEPS.length - 1}
          >
            Next →
          </button>
        </div>
      </section>
    </div>
  );
}
