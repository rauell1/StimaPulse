"use client";

import { useState, useTransition } from "react";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { saveStudioProjectAction } from "../actions";

/**
 * One click to keep the design: saves it as a new project with its first
 * assessment and opens the project. Asks for a name only when the project
 * has none yet.
 */
export function SaveProjectButton({
  draft,
  projectName,
  onNameChange,
  disabledReason,
  customerId,
  existingScenarioId,
  existingSiteId,
  buttonLabel,
}: {
  draft: PlanDraft | null;
  projectName: string;
  onNameChange: (name: string) => void;
  disabledReason: string | null;
  customerId?: string;
  existingScenarioId?: string;
  existingSiteId?: string;
  buttonLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const isExisting = Boolean(existingScenarioId && existingSiteId);
  const defaultLabel = buttonLabel ?? (isExisting ? "Save changes" : "Save as project");

  const save = () => {
    if (!draft) return;
    if (!projectName.trim()) { setOpen(true); return; }
    setError(null);
    startTransition(async () => {
      const result = await saveStudioProjectAction({
        projectName,
        draft,
        customerId,
        existingScenarioId,
        existingSiteId,
      });
      // Success navigates to the project; anything returned is a problem to show.
      if (result.error) { setError(result.error); setOpen(true); }
    });
  };

  return (
    <div className="studio-save">
      <button type="button" className="studio-button" onClick={save} disabled={pending || !draft} title={disabledReason ?? undefined}>
        {pending ? "Saving..." : defaultLabel}
      </button>
      {open && (
        <form className="studio-save-panel" onSubmit={event => { event.preventDefault(); save(); }}>
          <label className="studio-field">
            <span>Project name</span>
            <input value={projectName} maxLength={200} autoFocus onChange={event => onNameChange(event.target.value)} placeholder="Kisumu Health Centre solar" aria-invalid={error ? true : undefined} aria-describedby={error ? "studio-save-error" : undefined} />
          </label>
          {error && <p id="studio-save-error" className="studio-error" role="alert">{error}</p>}
          <div className="studio-actions">
            <button type="submit" className="studio-button" disabled={pending || !projectName.trim()}>
              {pending ? "Saving..." : isExisting ? "Save changes" : "Save"}
            </button>
            <button type="button" className="studio-button-quiet" onClick={() => { setOpen(false); setError(null); }}>Cancel</button>
          </div>
          <p className="studio-note">Saved to your organization&apos;s projects. You confirm the electricity price and calculate the final results from there.</p>
        </form>
      )}
    </div>
  );
}

/**
 * Saves the design (as a new project, or into the project it was opened
 * from) and opens the full assessment with everything already filled in.
 */
export function ContinueToAssessmentButton({
  draft,
  projectName,
  customerId,
  existingScenarioId,
  existingSiteId,
}: {
  draft: PlanDraft | null;
  projectName: string;
  customerId?: string;
  existingScenarioId?: string;
  existingSiteId?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const go = () => {
    if (!draft) return;
    setError(null);
    startTransition(async () => {
      const result = await saveStudioProjectAction({ projectName, draft, customerId, existingScenarioId, existingSiteId, continueTo: "assessment" });
      if (result.error) setError(result.error);
    });
  };
  return (
    <div className="studio-save">
      <button type="button" className="studio-button-quiet" onClick={go} disabled={pending || !draft || !projectName.trim()}>
        {pending ? "Saving..." : "Continue in the full assessment"}
      </button>
      {error && <p className="studio-error" role="alert">{error}</p>}
    </div>
  );
}
