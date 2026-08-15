import { getWorkspaceContext } from "@/features/workspace/queries";
import { getDecisionPlatformSummary } from "@/features/decision-platform/queries";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import {
  createFinanceCaseAction,
  createFleetAssetAction,
  createMarketDataAction,
  createRfqAction,
  createTelemetryConnectionAction,
  requestOptimizationStudyAction,
} from "@/features/decision-platform/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Delivery | SafariCharge" };

function SelectOptions({ options }: { options: Array<{ id: string; name: string; siteName?: string }> }) {
  return options.map((option) => <option key={option.id} value={option.id}>{option.siteName ? `${option.siteName} - ` : ""}{option.name}</option>);
}

export default async function DecisionsPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string }>;
}) {
  const context = await getWorkspaceContext();
  if (!context?.organization) return null;
  const summary = await getDecisionPlatformSummary(context.organization.id);
  const hasSites = summary.siteOptions.length > 0;
  const hasScenarios = summary.scenarioOptions.length > 0;
  const requestedScenarioId = (await searchParams).scenario;
  const selectedScenarioId = summary.scenarioOptions.some((item) => item.id === requestedScenarioId)
    ? requestedScenarioId
    : undefined;

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> Delivery</p>
        <h1>Move the recommendation toward implementation.</h1>
        <p className="ws-muted">Bring finance, suppliers, mobility assets and performance evidence together when the client is ready.</p>
      </header>

      {selectedScenarioId && <ProjectJourney scenarioId={selectedScenarioId} stage="delivery" />}

      <section className="journey-grid" aria-label="Delivery workflow">
        <article className="journey-card"><strong>Finance</strong><p>Test how the project could be funded and paid back.</p></article>
        <article className="journey-card"><strong>Suppliers</strong><p>Prepare a private request and compare compliant offers.</p></article>
        <article className="journey-card"><strong>Commission</strong><p>Connect operational data after installation and verify performance.</p></article>
      </section>

      <section className="ws-stats" aria-label="Decision platform records">
        <article><strong>{summary.marketRecords}</strong><span>market records</span></article>
        <article><strong>{summary.optimizationStudies}</strong><span>optimization studies</span></article>
        <article><strong>{summary.fleetAssets}</strong><span>mobility assets</span></article>
        <article><strong>{summary.financeCases}</strong><span>finance cases</span></article>
        <article><strong>{summary.rfqs}</strong><span>RFQs</span></article>
        <article><strong>{summary.telemetryConnections}</strong><span>telemetry connections</span></article>
      </section>

      {context.organization.role !== "viewer" ? <details className="advanced-disclosure">
        <summary>Advanced delivery tools and records</summary>
        <div className="advanced-content"><div className="settings-grid">
        <section className="settings-card">
          <p className="eyebrow">Phase 2</p><h2>Trusted market data</h2>
          <p className="ws-muted">Submit a sourced record for independent review. Submission does not activate it.</p>
          <form action={createMarketDataAction} className="settings-form">
            <label>Type<select name="type" required><option value="tariff">Tariff</option><option value="fuel-price">Fuel price</option><option value="grid-emissions">Grid emissions</option><option value="outage-profile">Outage profile</option></select></label>
            <label>Country code<input name="countryCode" required maxLength={2} placeholder="KE" /></label>
            <label>Utility<input name="utility" placeholder="Utility or regulator" /></label>
            <label>Currency<input name="currency" maxLength={3} placeholder="KES" /></label>
            <label>Version<input name="version" required placeholder="2026-08" /></label>
            <label>Effective from<input name="effectiveFrom" type="date" required /></label>
            <label>Source title<input name="sourceTitle" required /></label>
            <label>Source URL<input name="sourceUrl" type="url" required /></label>
            <label>Value<input name="value" required /></label>
            <button className="primary-button" type="submit">Submit for review</button>
          </form>
        </section>

        <section className="settings-card">
          <p className="eyebrow">Phase 3</p><h2>Optimize a scenario</h2>
          <p className="ws-muted">Runs a constrained annual search through the signed background-job path.</p>
          <form action={requestOptimizationStudyAction} className="settings-form">
            <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={summary.scenarioOptions} /></select></label>
            <label>Objective<select name="objective"><option value="balanced">Balanced</option><option value="lowest-lifecycle-cost">Lowest lifecycle cost</option><option value="highest-resilience">Highest resilience</option><option value="lowest-emissions">Lowest emissions</option></select></label>
            <button className="primary-button" disabled={!hasScenarios} type="submit">Start optimization</button>
          </form>
          {summary.recentStudies.length > 0 && <ul>{summary.recentStudies.map((study) => <li key={study.id}>{study.objective}: <strong>{study.status}</strong></li>)}</ul>}
        </section>

        <section className="settings-card">
          <p className="eyebrow">Phase 4</p><h2>Fleet and depot assets</h2>
          <form action={createFleetAssetAction} className="settings-form">
            <label>Site<select name="siteId" required disabled={!hasSites}><SelectOptions options={summary.siteOptions} /></select></label>
            <label>Asset type<select name="assetType"><option value="vehicle">Vehicle</option><option value="charger">Charger</option><option value="swap-cabinet">Swap cabinet</option><option value="transformer">Transformer</option></select></label>
            <label>Name<input name="name" required /></label>
            <button className="primary-button" disabled={!hasSites} type="submit">Add asset</button>
          </form>
        </section>

        <section className="settings-card">
          <p className="eyebrow">Phase 5</p><h2>Finance case</h2>
          <form action={createFinanceCaseAction} className="settings-form">
            <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={summary.scenarioOptions} /></select></label>
            <label>Name<input name="name" required /></label>
            <label>CAPEX, minor units<input name="capexMinor" type="number" min="0" required /></label>
            <label>Annual revenue<input name="annualRevenueMinor" type="number" min="0" required /></label>
            <label>Annual operating cost<input name="annualOperatingCostMinor" type="number" min="0" required /></label>
            <button className="primary-button" disabled={!hasScenarios} type="submit">Evaluate cash case</button>
          </form>
        </section>

        <section className="settings-card">
          <p className="eyebrow">Phase 6</p><h2>Private procurement</h2>
          <form action={createRfqAction} className="settings-form">
            <label>Project option<select name="scenarioId" defaultValue={selectedScenarioId} required disabled={!hasScenarios}><SelectOptions options={summary.scenarioOptions} /></select></label>
            <label>RFQ title<input name="title" required /></label>
            <label>Evaluation currency<input name="currency" required maxLength={3} /></label>
            <button className="primary-button" disabled={!hasScenarios} type="submit">Create draft RFQ</button>
          </form>
        </section>

        <section className="settings-card">
          <p className="eyebrow">Phase 7</p><h2>Operational evidence</h2>
          <p className="ws-muted">Connections remain pending until ownership and credentials are verified.</p>
          <form action={createTelemetryConnectionAction} className="settings-form">
            <label>Site<select name="siteId" required disabled={!hasSites}><SelectOptions options={summary.siteOptions} /></select></label>
            <label>Provider<select name="provider"><option value="victron-vrm">Victron VRM</option><option value="generic-csv">Generic interval CSV</option><option value="ocpp">OCPP provider</option></select></label>
            <label>External site ID<input name="externalSiteId" required /></label>
            <button className="primary-button" disabled={!hasSites} type="submit">Create pending connection</button>
          </form>
        </section>
        </div></div>
      </details> : (
        <section className="ws-card">
          <h2>Delivery records are view-only.</h2>
          <p className="ws-muted">Ask an organization member to create finance, supplier or monitoring records.</p>
        </section>
      )}
    </main>
  );
}
