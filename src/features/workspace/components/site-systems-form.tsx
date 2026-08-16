"use client";

import { useActionState } from "react";
import { updateSiteSystemsAction } from "@/features/workspace/actions";
import type { ActionState } from "@/features/workspace/schemas";
import { SYSTEMS, type SystemId } from "@/features/workspace/systems";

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
      {SYSTEMS.map((system) => (
        <label key={system.id}>
          <input type="checkbox" name={system.id} defaultChecked={Boolean(site[system.id])} /> {system.shortLabel}
        </label>
      ))}
      <button className="text-link" disabled={pending}>{pending ? "Saving..." : "Save systems"}</button>
      <span className="auth-error" role="alert">{state.error ?? ""}</span>
    </form>
  );
}
