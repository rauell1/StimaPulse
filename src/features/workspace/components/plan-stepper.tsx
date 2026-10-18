"use client";

import dynamic from "next/dynamic";
import { PlanInputsStep } from "./plan-inputs-step";
import { PlanReviewStep } from "./plan-review-step";
import { PlanSystemStep } from "./plan-system-step";
import { type PlanStepperProps, usePlanStepper } from "./use-plan-stepper";

const BomDetails = dynamic(() => import("./bom-details").then((m) => m.BomDetails));

/**
 * The three-step assessment wizard. State lives in usePlanStepper; each step
 * column is its own component.
 */
export function PlanStepper(props: PlanStepperProps) {
  const s = usePlanStepper(props);
  const { initialDraft, step, draft, publishing, stepNames, equipmentCatalog, autosave, topLevelSizing, goToStep } = s;
  return (
    <>
      {initialDraft && JSON.stringify(draft) !== JSON.stringify(initialDraft) && <p role="status">Inputs changed. Calculate again to update your saved results; the estimate below reflects your edits.</p>}
      <div className="draft-save-status" role="status" aria-live="polite">
        <span>{publishing ? "Saving your assessment…" : autosave.label}</span>
        {autosave.hasError && <button type="button" className="text-link" onClick={() => void autosave.retry()}>Retry saving</button>}
        {autosave.conflict && <button type="button" className="text-link" onClick={autosave.reload}>Reload latest draft</button>}
      </div>
      {!equipmentCatalog.ready && <p role="status">{equipmentCatalog.error ?? "Loading equipment for this market..."}{equipmentCatalog.error && <button type="button" onClick={equipmentCatalog.retry}>Retry equipment lookup</button>}</p>}
      <fieldset className="assessment-editor" disabled={!autosave.ready || autosave.conflict} inert={publishing}>
      <nav className="assessment-steps" aria-label="Assessment steps">
        {stepNames.map((name, index) => (
          <button key={name} type="button" aria-current={step === index ? "step" : undefined} onClick={() => goToStep(index)}>
            <span aria-hidden="true">{index + 1}.</span> {name}
          </button>
        ))}
      </nav>
      <p className="ws-muted">{step < 2 ? `Step ${step + 1} of 3. Calculate my system is on the last step.` : "Step 3 of 3. Check the details, then select Calculate my system."}</p>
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
      {step > 0 && <button type="button" className="secondary-button" onClick={() => goToStep(step - 1)}>Back</button>}
      {step < 2 && <button type="button" className="primary-button" onClick={() => goToStep(step + 1)}>{step === 0 ? "Continue to your system" : "Review and calculate"}</button>}
    </div>
    </fieldset>
    </>
  );
}
