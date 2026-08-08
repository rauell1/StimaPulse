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
}: {
  sites: SiteOption[];
  draft: PlanDraft;
  scenarioId?: string;
  initialName?: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    saveScenarioAction,
    {},
  );

  if (sites.length === 0) {
    return (
      <p className="ws-muted">
        Add a Grid, Solar, or EV site in Projects first. Borehole-only sites use the Water workspace.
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
        Site
        <select name="siteId" defaultValue={sites[0]?.id}>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.systems.join(" + ")})
            </option>
          ))}
        </select>
      </label>
      <label>
        Scenario name
        <input
          name="name"
          required
          maxLength={200}
          defaultValue={initialName ?? ""}
          placeholder="e.g. 6 kWp + 10 kWh baseline"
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
            : "Save scenario"}
      </button>
      {scenarioId && (
        <small className="field-hint">
          Saving writes the next assumption version - earlier versions and
          their runs are kept.
        </small>
      )}
    </form>
  );
}
