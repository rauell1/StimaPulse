"use client";

import { useState } from "react";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { currencyExponent } from "@/features/workspace/money-input";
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

const currencies = [...new Set(SUPPORTED_MARKETS.map(market => market.currency))].sort();
function CurrencyOptions() {
  return <>{currencies.map(currency => <option key={currency} value={currency}>{currency}</option>)}</>;
}

export function MarketDataForm() {
  return (
    <FormWithState action={createMarketDataAction} successMessage="Submitted for review. These prices are not active yet." className="settings-form">
      {(pending) => (
        <>
          <label>Type<select name="type" required><option value="tariff">Tariff</option><option value="fuel-price">Fuel price</option><option value="grid-emissions">Grid emissions</option><option value="outage-profile">Outage profile</option></select></label>
          <label>Country<select name="countryCode" required defaultValue="KE">{SUPPORTED_MARKETS.map(market => <option key={market.countryCode} value={market.countryCode}>{market.label}</option>)}</select></label>
          <label>Utility<input name="utility" placeholder="Utility or regulator" /></label>
          <label>Currency<select name="currency" defaultValue="KES"><CurrencyOptions /></select></label>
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
  scenarioOptions: Array<{ id: string; name: string; siteName?: string; countryCode?: string }>;
}) {
  const [selectedProject, setSelectedProject] = useState(selectedScenarioId ?? scenarioOptions[0]?.id ?? "");
  const [costCurrency, setCostCurrency] = useState<string>(() => SUPPORTED_MARKETS.find(market => market.countryCode === scenarioOptions.find(option => option.id === (selectedScenarioId ?? scenarioOptions[0]?.id))?.countryCode)?.currency ?? "KES");
  const step = String(10 ** -currencyExponent(costCurrency));
  return (
    <FormWithState action={requestOptimizationStudyAction} successMessage="Your comparison was requested. Check its status below." className="settings-form">
      {(pending) => (
        <>
          <label>Project option<select name="scenarioId" value={selectedProject} onChange={event => {
            setSelectedProject(event.target.value);
            const market = SUPPORTED_MARKETS.find(item => item.countryCode === scenarioOptions.find(option => option.id === event.target.value)?.countryCode);
            if (market) setCostCurrency(market.currency);
          }} required disabled={!hasScenarios}><SelectOptions options={scenarioOptions} /></select></label>
          <OptimizationControls />
          <fieldset key={`${selectedProject}-${costCurrency}`}>
            <legend>Confirm your equipment prices</legend>
            <p>Enter normal amounts in the project currency, as shown on your quotation.</p>
            <label>Currency<select name="costCurrency" value={costCurrency} onChange={event => setCostCurrency(event.target.value)}><CurrencyOptions /></select></label>
            <label>Solar cost per kWp<input name="pvCostPerKwp" type="number" required min="0" step={step} /></label>
            <label>Battery cost per kWh<input name="batteryCostPerKwh" type="number" required min="0" step={step} /></label>
            <label>Inverter cost per kW<input name="inverterCostPerKw" type="number" required min="0" step={step} /></label>
            <label>Other upfront costs<input name="fixedCost" type="number" required min="0" step={step} /></label>
            <label>Price source or quotation reference<input name="costSource" required minLength={5} maxLength={500} /></label>
            <label>Review date<input name="costReviewedAt" type="date" required /></label>
            <label><input name="costReviewed" type="checkbox" required />I reviewed these prices for this project and currency.</label>
          </fieldset>
          <TariffEvidenceFields key={selectedProject} />
          <button className="primary-button" disabled={!hasScenarios || pending} type="submit">{pending ? "Starting…" : "Compare equipment options"}</button>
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
  siteOptions: Array<{ id: string; name: string; siteName?: string; countryCode?: string }>;
}) {
  return (
    <FormWithState action={createFleetAssetAction} successMessage="Equipment added." className="settings-form">
      {(pending) => (
        <>
          <label>Site<select name="siteId" required disabled={!hasSites}><SelectOptions options={siteOptions} /></select></label>
          <label>Asset type<select name="assetType"><option value="vehicle">Vehicle</option><option value="charger">Charger</option><option value="swap-cabinet">Swap cabinet</option><option value="transformer">Transformer</option></select></label>
          <label>Name<input name="name" required /></label>
          <button className="primary-button" disabled={!hasSites || pending} type="submit">{pending ? "Adding…" : "Add equipment"}</button>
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
  scenarioOptions: Array<{ id: string; name: string; siteName?: string; countryCode?: string }>;
}) {
  const [scenarioId, setScenarioId] = useState(selectedScenarioId ?? scenarioOptions[0]?.id ?? "");
  const market = SUPPORTED_MARKETS.find(item => item.countryCode === scenarioOptions.find(option => option.id === scenarioId)?.countryCode);
  const currency = market?.currency;
  const amountStep = String(10 ** -(market?.minorUnitExponent ?? 2));
  return (
    <FormWithState action={createFinanceCaseAction} successMessage="Project cost check saved." className="settings-form">
      {(pending) => (
        <>
          <label>Project option<select name="scenarioId" value={scenarioId} onChange={event => setScenarioId(event.target.value)} required disabled={!hasScenarios}><SelectOptions options={scenarioOptions} /></select></label>
          <label>Name<input name="name" required /></label>
          <p className="field-hint">Enter normal amounts{currency ? ` in ${currency}` : " after choosing a supported project"}. For example, enter 120000 for a cost of 120,000.</p>
          <label>Upfront cost ({currency ?? "choose a project"})<input key={`${scenarioId}-upfront`} name="upfrontCost" type="number" inputMode="decimal" min="0" step={amountStep} required /></label>
          <label>Yearly income ({currency ?? "choose a project"})<input key={`${scenarioId}-income`} name="annualRevenue" type="number" inputMode="decimal" min="0" step={amountStep} required /></label>
          <label>Yearly running costs ({currency ?? "choose a project"})<input key={`${scenarioId}-running`} name="annualOperatingCost" type="number" inputMode="decimal" min="0" step={amountStep} required /></label>
          <button className="primary-button" disabled={!hasScenarios || !currency || pending} type="submit">{pending ? "Evaluating…" : "Check project costs"}</button>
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
  scenarioOptions: Array<{ id: string; name: string; siteName?: string; countryCode?: string }>;
}) {
  return (
    <FormWithState action={createRfqAction} successMessage="Supplier request saved as a draft." className="settings-form">
      {(pending) => (
        <>
          <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={scenarioOptions} /></select></label>
          <label>Request title<input name="title" required /></label>
          <label>Quote currency<select name="currency" required defaultValue="KES"><CurrencyOptions /></select></label>
          <button className="primary-button" disabled={!hasScenarios || pending} type="submit">{pending ? "Creating…" : "Prepare supplier request"}</button>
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
  siteOptions: Array<{ id: string; name: string; siteName?: string; countryCode?: string }>;
}) {
  return (
    <FormWithState action={createTelemetryConnectionAction} successMessage="Connection saved. It still needs setup before monitoring starts." className="settings-form">
      {(pending) => (
        <>
          <label>Site<select name="siteId" required disabled={!hasSites}><SelectOptions options={siteOptions} /></select></label>
          <label>Provider<select name="provider"><option value="victron-vrm">Victron VRM</option><option value="generic-csv">Generic interval CSV</option><option value="ocpp">OCPP provider</option></select></label>
          <label>Site reference from your provider<input name="externalSiteId" required /></label>
          <button className="primary-button" disabled={!hasSites || pending} type="submit">{pending ? "Creating…" : "Connect equipment"}</button>
        </>
      )}
    </FormWithState>
  );
}
