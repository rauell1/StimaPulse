"use client";

import { TariffEvidenceFields } from "./tariff-evidence-fields";
import { FormWithState } from "@/features/workspace/components/form-with-state";
import { SelectOptions } from "@/features/workspace/components/select-options";
import { OptimizationControls } from "@/features/workspace/components/optimization-controls";
import {
  createMarketDataAction,
  requestOptimizationStudyAction,
  createFleetAssetAction,
  createFinanceCaseAction,
  createRfqAction,
  createTelemetryConnectionAction,
} from "@/features/decision-platform/actions";

export function MarketDataForm() {
  return (
    <FormWithState action={createMarketDataAction} className="settings-form">
      {(pending) => (
        <>
          <label>Type<select name="type" required><option value="tariff">Tariff</option><option value="fuel-price">Fuel price</option><option value="grid-emissions">Grid emissions</option><option value="outage-profile">Outage profile</option></select></label>
          <label>Country code<input name="countryCode" required maxLength={2} placeholder="KE" /></label>
          <label>Utility<input name="utility" placeholder="Utility or regulator" /></label>
          <label>Currency<input name="currency" maxLength={3} placeholder="KES" /></label>
          <label>Version<input name="version" required placeholder="2026-08" /></label>
          <label>Effective from<input name="effectiveFrom" type="date" required /></label>
          <label>Source title<input name="sourceTitle" required /></label>
          <label>Source URL<input name="sourceUrl" type="url" required /></label>
          <label>Value<input name="value" required /></label>
          <button className="primary-button" type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit for review"}</button>
        </>
      )}
    </FormWithState>
  );
}

export function OptimizationRequestForm({
  selectedScenarioId,
  hasScenarios,
  scenarioOptions,
}: {
  selectedScenarioId: string | undefined;
  hasScenarios: boolean;
  scenarioOptions: Array<{ id: string; name: string; siteName?: string }>;
}) {
  return (
    <FormWithState action={requestOptimizationStudyAction} className="settings-form">
      {(pending) => (
        <>
          <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={scenarioOptions} /></select></label>
          <OptimizationControls />
          <fieldset>
            <legend>Reviewed project costs</legend>
            <p>Enter integer minor units (for example, cents) in the scenario currency. These inputs and their source are saved with the study.</p>
            <label>Currency<input name="costCurrency" required pattern="[A-Z]{3}" maxLength={3} placeholder="KES" /></label>
            <label>Solar cost per kWp<input name="pvMinorPerKwp" type="number" required min="0" step="1" /></label>
            <label>Battery cost per kWh<input name="batteryMinorPerKwh" type="number" required min="0" step="1" /></label>
            <label>Inverter cost per kW<input name="inverterMinorPerKw" type="number" required min="0" step="1" /></label>
            <label>Fixed project costs<input name="fixedMinor" type="number" required min="0" step="1" /></label>
            <label>Price source or quotation reference<input name="costSource" required minLength={5} maxLength={500} /></label>
            <label>Review date<input name="costReviewedAt" type="date" required /></label>
            <label><input name="costReviewed" type="checkbox" required />I reviewed these prices for this project and currency.</label>
          </fieldset>
          <TariffEvidenceFields />
          <button className="primary-button" disabled={!hasScenarios || pending} type="submit">{pending ? "Starting…" : "Start optimization"}</button>
        </>
      )}
    </FormWithState>
  );
}

export function FleetAssetForm({
  hasSites,
  siteOptions,
}: {
  hasSites: boolean;
  siteOptions: Array<{ id: string; name: string; siteName?: string }>;
}) {
  return (
    <FormWithState action={createFleetAssetAction} className="settings-form">
      {(pending) => (
        <>
          <label>Site<select name="siteId" required disabled={!hasSites}><SelectOptions options={siteOptions} /></select></label>
          <label>Asset type<select name="assetType"><option value="vehicle">Vehicle</option><option value="charger">Charger</option><option value="swap-cabinet">Swap cabinet</option><option value="transformer">Transformer</option></select></label>
          <label>Name<input name="name" required /></label>
          <button className="primary-button" disabled={!hasSites || pending} type="submit">{pending ? "Adding…" : "Add asset"}</button>
        </>
      )}
    </FormWithState>
  );
}

export function FinanceCaseForm({
  selectedScenarioId,
  hasScenarios,
  scenarioOptions,
}: {
  selectedScenarioId: string | undefined;
  hasScenarios: boolean;
  scenarioOptions: Array<{ id: string; name: string; siteName?: string }>;
}) {
  return (
    <FormWithState action={createFinanceCaseAction} className="settings-form">
      {(pending) => (
        <>
          <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={scenarioOptions} /></select></label>
          <label>Name<input name="name" required /></label>
          <label>CAPEX, minor units<input name="capexMinor" type="number" min="0" required /></label>
          <label>Annual revenue<input name="annualRevenueMinor" type="number" min="0" required /></label>
          <label>Annual operating cost<input name="annualOperatingCostMinor" type="number" min="0" required /></label>
          <button className="primary-button" disabled={!hasScenarios || pending} type="submit">{pending ? "Evaluating…" : "Evaluate cash case"}</button>
        </>
      )}
    </FormWithState>
  );
}

export function RfqForm({
  selectedScenarioId,
  hasScenarios,
  scenarioOptions,
}: {
  selectedScenarioId: string | undefined;
  hasScenarios: boolean;
  scenarioOptions: Array<{ id: string; name: string; siteName?: string }>;
}) {
  return (
    <FormWithState action={createRfqAction} className="settings-form">
      {(pending) => (
        <>
          <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={scenarioOptions} /></select></label>
          <label>RFQ title<input name="title" required /></label>
          <label>Evaluation currency<input name="currency" required maxLength={3} /></label>
          <button className="primary-button" disabled={!hasScenarios || pending} type="submit">{pending ? "Creating…" : "Create draft RFQ"}</button>
        </>
      )}
    </FormWithState>
  );
}

export function TelemetryConnectionForm({
  hasSites,
  siteOptions,
}: {
  hasSites: boolean;
  siteOptions: Array<{ id: string; name: string; siteName?: string }>;
}) {
  return (
    <FormWithState action={createTelemetryConnectionAction} className="settings-form">
      {(pending) => (
        <>
          <label>Site<select name="siteId" required disabled={!hasSites}><SelectOptions options={siteOptions} /></select></label>
          <label>Provider<select name="provider"><option value="victron-vrm">Victron VRM</option><option value="generic-csv">Generic interval CSV</option><option value="ocpp">OCPP provider</option></select></label>
          <label>External site ID<input name="externalSiteId" required /></label>
          <button className="primary-button" disabled={!hasSites || pending} type="submit">{pending ? "Creating…" : "Create pending connection"}</button>
        </>
      )}
    </FormWithState>
  );
}
