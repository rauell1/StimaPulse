"use client";

import { FormWithState } from "./form-with-state";
import { FieldError } from "./field-feedback";
import { saveScenarioAction } from "@/features/workspace/scenario-actions";
import type { PlanDraft } from "@/features/workspace/plan-draft";

export interface SiteOption {
  id: string;
  name: string;
  systems: string[];
}

export function SaveScenarioForm({
  sites,
  disabled = false,
  draft,
  scenarioId,
  name, onNameChange, siteId, onSiteChange, draftKey, onPublishingChange,
}: {
  sites: SiteOption[];
  disabled?: boolean;
  draft: PlanDraft;
  scenarioId?: string;
  name: string;
  onNameChange: (name: string) => void;
  siteId: string;
  onSiteChange: (siteId: string) => void;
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
      try { return await saveScenarioAction(previous,data); }
      finally { onPublishingChange(false); }
    }} className="ws-form" onSubmit={() => onPublishingChange(true)}>
      {pending => <>
      {/* The draft rides along as JSON; the server re-validates it and
          recomputes the preview snapshot itself. */}
      <input type="hidden" name="draft" value={JSON.stringify(draft)} />
      <input type="hidden" name="draftKey" value={draftKey} />
      {scenarioId && <input type="hidden" name="scenarioId" value={scenarioId} />}
      <label>
        Project
        <select
          name="siteId"
          value={siteId}
          onChange={event => onSiteChange(event.target.value)}
          disabled={!!scenarioId}
        >
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.systems.join(" + ")})
            </option>
          ))}
        </select>
        <FieldError name="siteId" />
      </label>
      {scenarioId && <input type="hidden" name="siteId" value={siteId} />}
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

      <button className="primary-button" disabled={pending || disabled} aria-busy={pending}>
        {pending
          ? "Saving…"
          : scenarioId
            ? "Save new version"
            : "Save assessment"}
      </button>
      {scenarioId && (
        <small className="field-hint">
          Saving creates the next option version. Earlier assessments remain available.
        </small>
      )}
      </>}
    </FormWithState>
  );
}
