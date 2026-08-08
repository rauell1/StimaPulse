"use client";

import { useActionState } from "react";
import { updateSiteSystemsAction } from "@/features/workspace/actions";
import type { ActionState } from "@/features/workspace/schemas";

interface SiteSystemsFormProps {
  site: {
    id: string;
    gridEnabled: boolean;
    solarEnabled: boolean;
    evChargingEnabled: boolean;
    waterPumpingEnabled: boolean;
  };
}

export function SiteSystemsForm({ site }: SiteSystemsFormProps) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateSiteSystemsAction,
    {},
  );

  return (
    <form action={formAction} className="site-systems-form">
      <input type="hidden" name="siteId" value={site.id} />
      <label><input type="checkbox" name="gridEnabled" defaultChecked={site.gridEnabled} /> Grid</label>
      <label><input type="checkbox" name="solarEnabled" defaultChecked={site.solarEnabled} /> Solar</label>
      <label><input type="checkbox" name="evChargingEnabled" defaultChecked={site.evChargingEnabled} /> EV</label>
      <label><input type="checkbox" name="waterPumpingEnabled" defaultChecked={site.waterPumpingEnabled} /> Borehole</label>
      <button className="text-link" disabled={pending}>{pending ? "Saving..." : "Save systems"}</button>
      <span className="auth-error" role="alert">{state.error ?? ""}</span>
    </form>
  );
}
