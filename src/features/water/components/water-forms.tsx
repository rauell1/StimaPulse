"use client";

import { useActionState } from "react";
import {
  createBoreholeAction,
  createDocumentAction,
  createEventAction,
  createManualReadingAction,
  createTankAction,
  createTestPumpingAction,
  enableWaterAction,
  saveWaterDemandAction,
  upsertPumpAction,
} from "../actions";
import type { WaterActionState } from "../schemas";

const initialState: WaterActionState = {};

function Feedback({ state }: { state: WaterActionState }) {
  return (
    <p className={state.error ? "auth-error" : "water-success"} role={state.error ? "alert" : "status"} aria-live="polite">
      {state.error ?? state.success ?? ""}
    </p>
  );
}

export function EnableWaterForm({ sites }: { sites: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(enableWaterAction, initialState);
  return (
    <form action={action} className="ws-form water-inline-form">
      <label>
        Site
        <select name="siteId" required>
          {sites.map((site) => (
            <option key={site.id} value={site.id}>{site.name}</option>
          ))}
        </select>
      </label>
      <label>
        Water source
        <select name="waterSourceType" defaultValue="borehole">
          <option value="borehole">Borehole</option>
          <option value="well">Well</option>
          <option value="surface-water">Surface water</option>
          <option value="utility">Utility</option>
          <option value="mixed">Mixed</option>
        </select>
      </label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Enabling…" : "Enable module"}</button>
    </form>
  );
}

export function BoreholeForm({ sites }: { sites: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createBoreholeAction, initialState);
  return (
    <form action={action} className="ws-form water-grid-form">
      <label>Site<select name="siteId" required>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
      <label>Asset ID<input name="assetCode" required placeholder="BH-001" /></label>
      <label>Borehole name<input name="name" required placeholder="Main production borehole" /></label>
      <label>
        Water use
        <select name="intendedUse" defaultValue="mixed">
          <option value="domestic">Domestic</option>
          <option value="irrigation">Irrigation</option>
          <option value="livestock">Livestock</option>
          <option value="commercial">Commercial</option>
          <option value="industrial">Industrial</option>
          <option value="institutional">Institutional</option>
          <option value="mixed">Mixed</option>
        </select>
      </label>
      <label>County / region<input name="countyRegion" placeholder="Machakos" /></label>
      <label>Drilled depth (m)<input name="drilledDepthM" type="number" min="0" step="0.01" /></label>
      <label>Effective depth (m)<input name="effectiveDepthM" type="number" min="0" step="0.01" /></label>
      <label>Pre-drilling expected yield (m³/h)<input name="expectedYieldM3H" type="number" min="0" step="0.01" /></label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Saving…" : "Create passport"}</button>
    </form>
  );
}

export function TestPumpingForm({ boreholes }: { boreholes: { id: string; name: string; assetCode: string }[] }) {
  const [state, action, pending] = useActionState(createTestPumpingAction, initialState);
  return (
    <form action={action} className="ws-form water-grid-form">
      <label>Borehole<select name="boreholeId" required>{boreholes.map((item) => <option key={item.id} value={item.id}>{item.assetCode} · {item.name}</option>)}</select></label>
      <label>Test date<input name="testDate" type="date" required /></label>
      <label>Static water level, SWL (m)<input name="staticWaterLevelM" type="number" min="0" step="0.01" required /></label>
      <label>Pumping water level, PWL (m)<input name="pumpingWaterLevelM" type="number" min="0" step="0.01" required /></label>
      <label>Test discharge (m³/h)<input name="pumpingRateM3H" type="number" min="0.01" step="0.01" required /></label>
      <label>Test duration (h)<input name="durationHours" type="number" min="0" step="0.1" /></label>
      <label>Pump intake depth (m)<input name="pumpIntakeDepthM" type="number" min="0" step="0.01" /></label>
      <label>Recovery time (min)<input name="recoveryTimeMinutes" type="number" min="0" step="1" /></label>
      <label>Transmissivity (m²/day)<input name="transmissivityM2Day" type="number" min="0" step="0.001" /></label>
      <label>Safe design yield (m³/h)<input name="safeDesignYieldM3H" type="number" min="0" step="0.01" /></label>
      <label>Maximum pumping (h/day)<input name="maxPumpingHoursDay" type="number" min="0" max="24" step="0.1" /></label>
      <label className="water-form-full">Comments<textarea name="comments" rows={2} /></label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Calculating…" : "Calculate and save"}</button>
    </form>
  );
}

export function PumpAssetForm({ boreholeId, existing }: {
  boreholeId: string;
  existing?: {
    manufacturer?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    pumpType: string;
    ratedFlowM3H?: number | null;
    ratedHeadM?: number | null;
    ratedPowerKw?: number | null;
    motorEfficiency?: number | null;
    installationDepthM?: number | null;
    installationDate?: string | null;
  } | null;
}) {
  const [state, action, pending] = useActionState(upsertPumpAction, initialState);
  return (
    <form action={action} className="ws-form water-grid-form">
      <input type="hidden" name="boreholeId" value={boreholeId} />
      <label>Manufacturer<input name="manufacturer" defaultValue={existing?.manufacturer ?? ""} placeholder="Grundfos" /></label>
      <label>Model<input name="model" defaultValue={existing?.model ?? ""} placeholder="SP 17-6" /></label>
      <label>Serial number<input name="serialNumber" defaultValue={existing?.serialNumber ?? ""} /></label>
      <label>
        Pump type
        <select name="pumpType" defaultValue={existing?.pumpType ?? "submersible"}>
          <option value="submersible">Submersible AC</option>
          <option value="solar-dc">Solar DC</option>
          <option value="surface">Surface</option>
          <option value="borehole">Borehole (lineshaft)</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label>Rated flow (m³/h)<input name="ratedFlowM3H" type="number" min="0" step="0.01" defaultValue={existing?.ratedFlowM3H ?? ""} /></label>
      <label>Rated head (m)<input name="ratedHeadM" type="number" min="0" step="0.1" defaultValue={existing?.ratedHeadM ?? ""} /></label>
      <label>Rated power (kW)<input name="ratedPowerKw" type="number" min="0" step="0.01" defaultValue={existing?.ratedPowerKw ?? ""} /></label>
      <label>Motor efficiency (0-1)<input name="motorEfficiency" type="number" min="0.01" max="1" step="0.01" defaultValue={existing?.motorEfficiency ?? ""} placeholder="0.92" /></label>
      <label>Installation depth (m)<input name="installationDepthM" type="number" min="0" step="0.1" defaultValue={existing?.installationDepthM ?? ""} /></label>
      <label>Installation date<input name="installationDate" type="date" defaultValue={existing?.installationDate ?? ""} /></label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Saving…" : existing ? "Update pump" : "Add pump"}</button>
    </form>
  );
}

export function TankForm({ siteId }: { siteId: string }) {
  const [state, action, pending] = useActionState(createTankAction, initialState);
  return (
    <form action={action} className="ws-form water-grid-form">
      <input type="hidden" name="siteId" value={siteId} />
      <label>Tank name<input name="name" required placeholder="Elevated storage tank 1" /></label>
      <label>Total capacity (m³)<input name="capacityM3" type="number" min="0.1" step="0.1" required /></label>
      <label>Usable fraction (0-1)<input name="usableFraction" type="number" min="0.01" max="1" step="0.01" defaultValue="0.9" /></label>
      <label>Elevation (m above pump discharge)<input name="elevationM" type="number" min="0" step="0.1" /></label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Saving…" : "Add tank"}</button>
    </form>
  );
}

export function EventForm({ boreholeId }: { boreholeId: string }) {
  const [state, action, pending] = useActionState(createEventAction, initialState);
  return (
    <form action={action} className="ws-form water-grid-form">
      <input type="hidden" name="boreholeId" value={boreholeId} />
      <label>Event date<input name="eventDate" type="date" required /></label>
      <label>
        Type
        <select name="eventType" defaultValue="other">
          <option value="survey">Hydrogeological survey</option>
          <option value="drilling">Drilling completed</option>
          <option value="test-pumping">Test pumping</option>
          <option value="water-quality">Water quality analysis</option>
          <option value="pump-installation">Pump installed</option>
          <option value="solarization">Solarization completed</option>
          <option value="inspection">Inspection</option>
          <option value="maintenance">Maintenance</option>
          <option value="overhaul">Overhaul</option>
          <option value="repair">Repair</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label className="water-form-full">Title<input name="title" required placeholder="24-hour test pumping at 5.5 m³/h" /></label>
      <label className="water-form-full">Notes<textarea name="notes" rows={2} /></label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Saving…" : "Add to timeline"}</button>
    </form>
  );
}

export function DocumentForm({ boreholeId }: { boreholeId: string }) {
  const [state, action, pending] = useActionState(createDocumentAction, initialState);
  return (
    <form action={action} className="ws-form water-grid-form">
      <input type="hidden" name="boreholeId" value={boreholeId} />
      <label>
        Category
        <select name="category" defaultValue="other">
          <option value="hydrogeological-survey">Hydrogeological survey</option>
          <option value="wra-permit">WRA permit</option>
          <option value="drilling-report">Drilling report</option>
          <option value="borehole-completion">Borehole completion record</option>
          <option value="test-pumping-report">Test pumping report</option>
          <option value="water-quality">Water quality analysis</option>
          <option value="camera-inspection">Camera inspection</option>
          <option value="pump-datasheet">Pump datasheet</option>
          <option value="pump-curve">Pump curve</option>
          <option value="installation-report">Installation/commissioning report</option>
          <option value="solar-design">Solar pumping design</option>
          <option value="maintenance-report">Maintenance report</option>
          <option value="overhaul-report">Overhaul report</option>
          <option value="warranty">Warranty</option>
          <option value="photograph">Photograph</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label>Title<input name="title" required placeholder="24-hour test pumping report March 2024" /></label>
      <label className="water-form-full">
        Link (Google Drive, Dropbox, or other URL)
        <input name="objectKey" type="url" required placeholder="https://drive.google.com/file/…" />
      </label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Saving…" : "Register document"}</button>
    </form>
  );
}

export function WaterDemandForm({ boreholeId, existing }: {
  boreholeId: string;
  existing?: { demandM3Day?: number | null; demandCategory?: string | null; demandNotes?: string | null } | null;
}) {
  const [state, action, pending] = useActionState(saveWaterDemandAction, initialState);
  return (
    <form action={action} className="ws-form water-grid-form">
      <input type="hidden" name="boreholeId" value={boreholeId} />
      <label>
        Demand category
        <select name="demandCategory" defaultValue={existing?.demandCategory ?? "mixed"}>
          <option value="domestic">Domestic</option>
          <option value="irrigation">Irrigation</option>
          <option value="livestock">Livestock</option>
          <option value="institutional">Institutional</option>
          <option value="commercial">Commercial</option>
          <option value="industrial">Industrial</option>
          <option value="mixed">Mixed / custom</option>
        </select>
      </label>
      <label>
        Estimated daily demand (m³/day)
        <input name="estimatedDemandM3Day" type="number" min="0.1" step="0.1" required defaultValue={existing?.demandM3Day ?? ""} />
      </label>
      <label className="water-form-full">Notes / assumptions<textarea name="notes" rows={2} defaultValue={existing?.demandNotes ?? ""} /></label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Saving…" : "Save demand"}</button>
    </form>
  );
}

export function ManualReadingForm({ boreholeId }: { boreholeId: string }) {
  const [state, action, pending] = useActionState(createManualReadingAction, initialState);
  return (
    <form action={action} className="ws-form water-grid-form">
      <input type="hidden" name="boreholeId" value={boreholeId} />
      <label>Date<input name="readingDate" type="date" required /></label>
      <label>Static water level (m)<input name="staticWaterLevelM" type="number" min="0" step="0.01" /></label>
      <label>Pumping water level (m)<input name="pumpingWaterLevelM" type="number" min="0" step="0.01" /></label>
      <label>Flow (m³/h)<input name="flowM3H" type="number" min="0" step="0.01" /></label>
      <label>Pump power (kW)<input name="powerKw" type="number" min="0" step="0.01" /></label>
      <label>Tank level (m³)<input name="tankLevelM3" type="number" min="0" step="0.1" /></label>
      <label className="water-form-full">Notes<textarea name="notes" rows={1} /></label>
      <Feedback state={state} />
      <button className="primary-button" disabled={pending}>{pending ? "Saving…" : "Record reading"}</button>
    </form>
  );
}
