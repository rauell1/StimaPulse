"use client";

import type { ReactNode } from "react";
import { FormWithState } from "./form-with-state";
import { MissingFields } from "./missing-fields";
import { FieldError } from "./field-feedback";
import { TariffEvidenceFields, type TariffEvidencePreset } from "./tariff-evidence-fields";
import { calculateScenarioAction } from "@/features/workspace/scenario-actions";
import type { PlanDraft } from "@/features/workspace/plan-draft";

export interface SiteOption {
  id: string;
  name: string;
  systems: string[];
  /** The project's country, chosen when the project was created. */
  countryCode?: string;
}

export function SaveScenarioForm({
  sites,
  disabled = false,
  tariffPreset,
  draft,
  scenarioId,
  name, onNameChange, siteId, draftKey, onPublishingChange,
  estimate, defaultEffectiveFrom,
}: {
  sites: SiteOption[];
  disabled?: boolean;
  tariffPreset?: TariffEvidencePreset | null;
  draft: PlanDraft;
  scenarioId?: string;
  name: string;
  onNameChange: (name: string) => void;
  siteId: string;
  draftKey: string;
  onPublishingChange: (publishing: boolean) => void;
  /** The estimate, shown between the confirmation fields and the Calculate button. */
  estimate?: ReactNode;
  /** The bill month when known, to prefill "Prices apply from". */
  defaultEffectiveFrom?: string;
}) {
  if (sites.length === 0) {
    return (
      <p className="ws-muted">
        Add a solar, grid, or EV project first. Water-only projects use the Water workspace.
      </p>
    );
  }

  return (
    <FormWithState action={async (previous, data) => {
      try { return await calculateScenarioAction(previous,data); }
      finally { onPublishingChange(false); }
    }} className="ws-form" onSubmit={() => onPublishingChange(true)}>
      {pending => <>
      {/* The draft rides along as JSON; the server re-validates it and
          recomputes the preview snapshot itself. */}
      <input type="hidden" name="draft" value={JSON.stringify(draft)} />
      <input type="hidden" name="draftKey" value={draftKey} />
      {scenarioId && <input type="hidden" name="scenarioId" value={scenarioId} />}
      {/* The project is chosen at the top of step 1; it is submitted from here. */}
      <input type="hidden" name="siteId" value={siteId} />
      <section className="assessment-confirm" aria-labelledby="assessment-confirm-title">
        <div className="assessment-confirm-header">
          <h3 id="assessment-confirm-title">Before you calculate</h3>
          <p className="assessment-confirm-project">
            <span className="assessment-confirm-project-label">Project</span>
            <strong>{sites.find(site => site.id === siteId)?.name ?? "Choose a project in step 1"}</strong>
          </p>
        </div>
        <FieldError name="siteId" />
        <label className="assessment-name-field">
          <span className="field-name">Assessment name</span>
          <input
            name="name"
            required
            data-missing-label="Assessment name"
            maxLength={200}
            value={name}
            onChange={event => onNameChange(event.target.value)}
            placeholder="e.g. Main building backup plan"
          />
          <FieldError name="name" />
        </label>

        <TariffEvidenceFields key={JSON.stringify([draft.countryCode, draft.offPeakPriceMajor, draft.peakPriceMajor, draft.demandChargePerKwMajor, tariffPreset])} preset={tariffPreset} defaultEffectiveFrom={defaultEffectiveFrom} uploadHint="No web link? Describe the bill above. You can add a photo of it under Upload your bill or documents in step 1." />
      </section>

      {estimate}

      <div className="calculation-allowance-notice" role="note">
        <div className="allowance-badge">
          <strong>1 calculation</strong> from your monthly allowance
        </div>
        <p className="allowance-detail">
          Runs a full 8,760-hour annual simulation with solar generation, battery storage, and grid interaction. Results are saved and versioned under your project.
        </p>
      </div>

      <div className="calculate-row">
        <button className="primary-button is-large" disabled={pending || disabled} aria-busy={pending}>
          {pending ? "Starting calculation..." : "Calculate my system"}
        </button>
        <MissingFields />
      </div>
      <p className="field-hint">Calculating saves your inputs and takes about two minutes. You can leave this page; your results open on your project when they are ready.</p>
      {scenarioId && (
        <small className="field-hint">
          Changed inputs create a new version. Matching inputs reuse an active or completed calculation; earlier results remain available.
        </small>
      )}
      </>}
    </FormWithState>
  );
}
