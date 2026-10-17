"use client";

import { FormWithState } from "./form-with-state";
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
      <p className="ws-muted">Project: <strong>{sites.find(site => site.id === siteId)?.name ?? "Choose a project in step 1"}</strong></p>
      <FieldError name="siteId" />
      <label>
        Assessment name
        <input
          name="name"
          required
          maxLength={200}
          value={name}
          onChange={event => onNameChange(event.target.value)}
          placeholder="e.g. Main building backup plan"
        />
        <FieldError name="name" />
      </label>

      <TariffEvidenceFields key={JSON.stringify([draft.countryCode, draft.offPeakPriceMajor, draft.peakPriceMajor, draft.demandChargePerKwMajor, tariffPreset])} preset={tariffPreset} uploadHint="No web link? Describe the bill above. You can add a photo of it under Upload your bill or documents in step 1." />
      <p>Calculating saves your inputs and prepares server results. You can leave this page and return to your project.</p>
      <button className="primary-button" disabled={pending || disabled} aria-busy={pending}>
        {pending ? "Starting calculation..." : "Calculate my system"}
      </button>
      {scenarioId && (
        <small className="field-hint">
          Changed inputs create a new version. Matching inputs reuse an active or completed calculation; earlier results remain available.
        </small>
      )}
      </>}
    </FormWithState>
  );
}
