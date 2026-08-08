"use client";

import { useActionState } from "react";
import { createBoreholeAction, createTestPumpingAction, enableWaterAction } from "../actions";
import type { WaterActionState } from "../schemas";

const initialState: WaterActionState = {};

function Feedback({ state }: { state: WaterActionState }) {
  return <p className={state.error ? "auth-error" : "water-success"} role="status" aria-live="polite">{state.error ?? state.success ?? ""}</p>;
}

export function EnableWaterForm({ sites }: { sites: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(enableWaterAction, initialState);
  return <form action={action} className="ws-form water-inline-form"><label>Site<select name="siteId" required>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label><label>Water source<select name="waterSourceType" defaultValue="borehole"><option value="borehole">Borehole</option><option value="well">Well</option><option value="surface-water">Surface water</option><option value="utility">Utility</option><option value="mixed">Mixed</option></select></label><Feedback state={state} /><button className="primary-button" disabled={pending}>{pending ? "Enabling…" : "Enable module"}</button></form>;
}

export function BoreholeForm({ sites }: { sites: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createBoreholeAction, initialState);
  return <form action={action} className="ws-form water-grid-form"><label>Site<select name="siteId" required>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label><label>Asset ID<input name="assetCode" required placeholder="BH-001" /></label><label>Borehole name<input name="name" required placeholder="Main production borehole" /></label><label>Water use<select name="intendedUse" defaultValue="mixed"><option value="domestic">Domestic</option><option value="irrigation">Irrigation</option><option value="livestock">Livestock</option><option value="commercial">Commercial</option><option value="industrial">Industrial</option><option value="institutional">Institutional</option><option value="mixed">Mixed</option></select></label><label>County / region<input name="countyRegion" placeholder="Machakos" /></label><label>Drilled depth (m)<input name="drilledDepthM" type="number" min="0" step="0.01" /></label><label>Effective depth (m)<input name="effectiveDepthM" type="number" min="0" step="0.01" /></label><label>Pre-drilling expected yield (m³/h)<input name="expectedYieldM3H" type="number" min="0" step="0.01" /></label><Feedback state={state} /><button className="primary-button" disabled={pending}>{pending ? "Saving…" : "Create passport"}</button></form>;
}

export function TestPumpingForm({ boreholes }: { boreholes: { id: string; name: string; assetCode: string }[] }) {
  const [state, action, pending] = useActionState(createTestPumpingAction, initialState);
  return <form action={action} className="ws-form water-grid-form"><label>Borehole<select name="boreholeId" required>{boreholes.map((item) => <option key={item.id} value={item.id}>{item.assetCode} · {item.name}</option>)}</select></label><label>Test date<input name="testDate" type="date" required /></label><label>Static water level, SWL (m)<input name="staticWaterLevelM" type="number" min="0" step="0.01" required /></label><label>Pumping water level, PWL (m)<input name="pumpingWaterLevelM" type="number" min="0" step="0.01" required /></label><label>Test discharge (m³/h)<input name="pumpingRateM3H" type="number" min="0.01" step="0.01" required /></label><label>Safe design yield (m³/h)<input name="safeDesignYieldM3H" type="number" min="0" step="0.01" /></label><label>Maximum pumping (h/day)<input name="maxPumpingHoursDay" type="number" min="0" max="24" step="0.1" /></label><Feedback state={state} /><button className="primary-button" disabled={pending}>{pending ? "Calculating…" : "Calculate and save"}</button></form>;
}
