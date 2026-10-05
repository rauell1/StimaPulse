"use client";

import { useActionState } from "react";
import { saveScenarioAction } from "@/features/workspace/scenario-actions";
import type { ActionState } from "@/features/workspace/schemas";
import type { PlanDraft } from "@/features/workspace/plan-draft";

export interface SiteOption {
  id: string;
  name: string;
  systems: string[];
}

export function SaveScenarioForm({
  sites,
  draft,
  scenarioId,
  initialName,
  initialSiteId,
}: {
  sites: SiteOption[];
  draft: PlanDraft;
  scenarioId?: string;
  initialName?: string;
  /** Preselects the project the user started this assessment from. */
  initialSiteId?: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    saveScenarioAction,
    {},
  );

  if (sites.length === 0) {
    return (
      <p className="ws-muted">
        Add a solar, grid, or EV project first. Water-only projects use the Water workspace.
      </p>
    );
  }

  return (
    <form action={formAction} className="ws-form">
      {/* The draft rides along as JSON; the server re-validates it and
          recomputes the preview snapshot itself. */}
      <input type="hidden" name="draft" value={JSON.stringify(draft)} />
      {scenarioId && <input type="hidden" name="scenarioId" value={scenarioId} />}
      <label>
        Project
        <select
          name="siteId"
          defaultValue={sites.some((s) => s.id === initialSiteId) ? initialSiteId : sites[0]?.id}
        >
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.systems.join(" + ")})
            </option>
          ))}
        </select>
      </label>
      <label>
        Assessment name
        <input
          name="name"
          required
          maxLength={200}
          defaultValue={initialName ?? ""}
          placeholder="e.g. Main building backup plan"
        />
      </label>
      <p className="auth-error" role="alert" aria-live="polite">
        {state.error ?? ""}
      </p>
      <button className="primary-button" disabled={pending} aria-busy={pending}>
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
    </form>
  );
}
