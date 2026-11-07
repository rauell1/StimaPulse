"use client";

import dynamic from "next/dynamic";
import { PlanInputsStep } from "./plan-inputs-step";
import { PlanReviewStep } from "./plan-review-step";
import { PlanSystemStep } from "./plan-system-step";
import { type PlanStepperProps, usePlanStepper } from "./use-plan-stepper";

const BomDetails = dynamic(() => import("./bom-details").then((m) => m.BomDetails));

const STEP_HINTS = ["Use, prices, location", "Equipment and costs", "Check, then calculate"];

/**
 * The three-step assessment wizard. State lives in usePlanStepper; each step
 * column is its own component.
 */
export function PlanStepper(props: PlanStepperProps) {
  const s = usePlanStepper(props);
  const { initialDraft, step, draft, publishing, stepNames, equipmentCatalog, autosave, topLevelSizing, goToStep } = s;
  // A design saved from the Design studio carries its hourly power use.
  const fromStudio = /studio/i.test(initialDraft?.measuredLoadSource ?? "");
  return (
    <>
      {initialDraft && JSON.stringify(draft) !== JSON.stringify(initialDraft) && <p role="status">Inputs changed. Calculate again to update your saved results; the estimate below reflects your edits.</p>}
      <div className="draft-save-status" role="status" aria-live="polite">
        <span>{publishing ? "Saving your assessment…" : autosave.label}</span>
        {autosave.hasError && <button type="button" className="text-link" onClick={() => void autosave.retry()}>Retry saving</button>}
        {autosave.conflict && <button type="button" className="text-link" onClick={autosave.reload}>Reload latest draft</button>}
      </div>
      {!equipmentCatalog.ready && <p role="status">{equipmentCatalog.error ?? "Loading equipment for this market..."}{equipmentCatalog.error && <button type="button" onClick={equipmentCatalog.retry}>Retry equipment lookup</button>}</p>}
      {fromStudio && (
        <p className="assessment-from-studio" role="status">
          <strong>Filled in from the Design studio.</strong> Your site, power use, sunshine, system and prices are already here. Check each section, change what you need, then calculate.
        </p>
      )}
      <fieldset className="assessment-editor" disabled={!autosave.ready || autosave.conflict} inert={publishing}>
      <nav className="assessment-steps" aria-label="Assessment steps">
        <ol>
          {stepNames.map((name, index) => (
            <li key={name}>
              <button type="button" aria-current={step === index ? "step" : undefined} data-done={index < step || undefined} onClick={() => goToStep(index)}>
                <span className="assessment-step-number" aria-hidden="true">{index < step ? "✓" : index + 1}</span>
                <span><strong>{name}</strong><small>{STEP_HINTS[index]}</small></span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="assessment-body">
      <div className="plan-calculator guided-assessment">
      <PlanInputsStep s={s} />
      <PlanSystemStep s={s} />
      <PlanReviewStep s={s} />
    </div>
    {step === 1 && topLevelSizing && (
      <details className="full-width-engineering-report engineering-details">
        <summary>See equipment and calculation details</summary>
        <BomDetails sizing={topLevelSizing} />
      </details>
    )}
    <div className="assessment-step-actions">
      <div className="assessment-progress">
        <ol className="assessment-dots" aria-hidden="true">
          {stepNames.map((name, index) => <li key={name} data-state={index < step ? "done" : index === step ? "current" : undefined} />)}
        </ol>
        <span>Step {step + 1} of {stepNames.length}{step < 2 ? ". Calculate my system is on the last step." : ""}</span>
      </div>
      <div className="assessment-step-buttons">
        {step > 0 && <button type="button" className="secondary-button" onClick={() => goToStep(step - 1)}>Back</button>}
        {step < 2 && <button type="button" className="primary-button" onClick={() => goToStep(step + 1)}>{step === 0 ? "Continue to your system" : "Review and calculate"}</button>}
      </div>
    </div>
    </div>
    </fieldset>
    </>
  );
}
