"use client";

import { useActionState } from "react";
import { updateSiteSystemsAction } from "@/features/workspace/actions";
import type { ActionState } from "@/features/workspace/schemas";
import { AVAILABLE_SYSTEMS, SYSTEMS, type SystemId } from "@/features/workspace/systems";

interface SiteSystemsFormProps {
  site: { id: string } & Partial<Record<SystemId, boolean>>;
}

export function SiteSystemsForm({ site }: SiteSystemsFormProps) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateSiteSystemsAction,
    {},
  );

  return (
    <form action={formAction} className="site-systems-form">
      <input type="hidden" name="siteId" value={site.id} />
      {AVAILABLE_SYSTEMS.map((system) => (
        <label key={system.id}>
          <input type="checkbox" name={system.id} defaultChecked={Boolean(site[system.id])} /> {system.shortLabel}
        </label>
      ))}
      {/* Hidden systems keep their current setting when the others are saved. */}
      {SYSTEMS.filter((system) => !AVAILABLE_SYSTEMS.includes(system) && site[system.id]).map((system) => (
        <input key={system.id} type="hidden" name={system.id} value="on" />
      ))}
      <button className="text-link" disabled={pending}>{pending ? "Saving..." : "Save systems"}</button>
      <span className="auth-error" role="alert">{state.error ?? ""}</span>
    </form>
  );
}
