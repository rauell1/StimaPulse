import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { energyInsights } from "@/domain/energy-insights";
import { EnergyDonut } from "@/features/workspace/components/energy-donut";
import { PrintReportButton } from "@/features/workspace/components/print-report-button";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { ProposalCharts } from "@/features/workspace/components/proposal-charts";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { formatMoneyMinor, formatCurrencyAmount } from "@/lib/format";
import type { BuildableSystem } from "@/domain/sizing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Client proposal | SafariCharge V2.1" };

function moneyMajor(amount: number, currency: string): string {
  const market = SUPPORTED_MARKETS.find((item) => item.currency === currency);
  return formatCurrencyAmount(amount, currency, market?.countryCode, 2);
}

function moneyMinor(minor: number, currency: string): string {
  const market = SUPPORTED_MARKETS.find((item) => item.currency === currency);
  return formatMoneyMinor(minor, currency, market?.minorUnitExponent ?? 2, market?.countryCode);
}

function exponentFor(currency: string): number {
  return SUPPORTED_MARKETS.find((m) => m.currency === currency)?.minorUnitExponent ?? 2;
}

function QuotationTable({ sizing, currency }: { sizing: BuildableSystem; currency: string }) {
  const { bom, cost } = sizing;

  // Group line items: equipment items get listed individually; cable and BOS
  // are rolled up into one line each for a client-friendly view.
  const equipment = bom.lineItems.filter((item) => item.category === "equipment");
  const bosTotal = bom.lineItems
    .filter((item) => item.category === "cable" || item.category === "balance-of-system")
    .reduce((sum, item) => sum + item.total, 0);

  return (
    <div className="proposal-quotation">
      <p className="proposal-quotation-note">
        Indicative component pricing from the SafariCharge catalog ({bom.source}, effective {bom.effectiveFrom ?? "see catalog"}).
        All amounts in {currency}. Prices are estimates and require supplier confirmation before procurement.
      </p>
      <div style={{ overflowX: "auto" }}>
        <table className="report-table proposal-bom-table">
          <thead>
            <tr>
              <th style={{ width: "auto" }}>Component</th>
              <th style={{ width: "80px", textAlign: "right" }}>Qty</th>
              <th style={{ width: "120px", textAlign: "right" }}>Unit price</th>
              <th style={{ width: "130px", textAlign: "right" }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {equipment.map((item) => (
              <tr key={item.itemId}>
                <td>
                  <strong>{item.description}</strong>
                  <br />
                  <small style={{ color: "#6d7f6a" }}>{item.specification}</small>
                </td>
                <td style={{ textAlign: "right" }}>{item.quantity} {item.unit}</td>
                <td style={{ textAlign: "right" }}>{moneyMajor(item.unitPrice, currency)}</td>
                <td style={{ textAlign: "right", fontWeight: 600 }}>{moneyMajor(item.total, currency)}</td>
              </tr>
            ))}
            {bosTotal > 0 && (
              <tr>
                <td>
                  <strong>Balance of system</strong>
                  <br />
                  <small style={{ color: "#6d7f6a" }}>Mounting structure, cabling, connectors, protection, earthing, transport</small>
                </td>
                <td style={{ textAlign: "right" }}>1 lot</td>
                <td style={{ textAlign: "right" }}>&mdash;</td>
                <td style={{ textAlign: "right", fontWeight: 600 }}>{moneyMajor(bosTotal, currency)}</td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} style={{ paddingTop: "12px", fontWeight: 700 }}>Equipment &amp; balance of system</td>
              <td style={{ textAlign: "right", fontWeight: 700, paddingTop: "12px" }}>{moneyMajor(cost.equipment + bosTotal, currency)}</td>
            </tr>
            <tr>
              <td colSpan={3}>Installation &amp; commissioning (10% of equipment &amp; BOS)</td>
              <td style={{ textAlign: "right" }}>{moneyMajor(cost.installation, currency)}</td>
            </tr>
            <tr style={{ borderBottom: "2px solid #cfd5cc" }}>
              <td colSpan={3} style={{ fontWeight: 700 }}>Sub-total before VAT</td>
              <td style={{ textAlign: "right", fontWeight: 700 }}>{moneyMajor(cost.preVat, currency)}</td>
            </tr>
            <tr>
              <td colSpan={3}>VAT (16%)</td>
              <td style={{ textAlign: "right" }}>{moneyMajor(cost.vat, currency)}</td>
            </tr>
            <tr className="proposal-bom-total">
              <td colSpan={3} style={{ fontWeight: 800, fontSize: "15px" }}>Total turnkey cost</td>
              <td style={{ textAlign: "right", fontWeight: 800, fontSize: "15px" }}>{moneyMajor(cost.total, currency)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="report-note">
        Catalog review status: {bom.reviewStatus ?? "unreviewed"}. Prices are ex-works unless stated.
        A qualified installer must carry out a site survey and issue a final bill of quantities before any purchasing commitment.
      </p>
    </div>
  );
}

export default async function ProposalPage({ params }: { params: Promise<{ scenarioId: string; runId: string }> }) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");
  const { scenarioId, runId } = await params;
  const query = await safeQuery("client proposal run", () => getRunRecord(organization.id, runId));
  if (!query.ok) return <DegradedNotice />;
  const run = query.data;
  if (!run || run.scenarioId !== scenarioId || run.status !== "succeeded" || !run.outputs) notFound();

  const { inputs, outputs } = run;
  const { dispatch, financial } = outputs;
  const insights = energyInsights(outputs);
  const renewable = dispatch.renewableFrac === null ? null : dispatch.renewableFrac * 100;
  const authoritative = run.authority === "authoritative";
  const currency = inputs.site.currency;
  const exponent = exponentFor(currency);
  const sizing = inputs.engineeringSizing as BuildableSystem | undefined;

  return (
    <main className="report proposal-report">
      <div className="report-toolbar no-print">
        <Link className="text-link" href={`/workspace/projects/${scenarioId}`}>Back to project</Link>
        <PrintReportButton />
        <Link className="oauth-button" href={`/workspace/projects/${scenarioId}/report/${run.id}`}>Full engineering report</Link>
        <Link className="oauth-button" href={`/workspace/assistant?run=${run.id}`}>Ask about this proposal</Link>
      </div>
      <div className="no-print"><ProjectJourney scenarioId={scenarioId} stage="proposal" proposalRunId={run.id} /></div>
      {!authoritative && (
        <p className="report-preview-banner" role="note">
          PLANNING PREVIEW. Confirm an authoritative run before using this proposal for a purchasing decision.
        </p>
      )}
      <header className="proposal-cover">
        <p className="eyebrow"><span /> SafariCharge proposal</p>
        <h1>A clearer energy future for {run.siteName}</h1>
        <p>Prepared for {run.organizationName} using the {run.scenarioName} project option.</p>
        <div className="proposal-hero-kpis">
          <strong>{inputs.pv.dcKwp.toFixed(1)} kWp solar</strong>
          <strong>{inputs.battery.usableKwh.toFixed(1)} kWh storage</strong>
          <strong>{renewable === null ? "Renewable share not calculated" : `${renewable.toFixed(0)}% renewable share`}</strong>
          {sizing && <strong>{moneyMajor(sizing.cost.total, currency)} turnkey est.</strong>}
        </div>
      </header>

      <section>
        <h2>Our recommendation</h2>
        <p>
          Proceed to detailed site survey and equipment validation for a {inputs.pv.dcKwp.toFixed(1)} kWp solar array,{" "}
          {inputs.inverter.acKw.toFixed(1)} kW inverter and {inputs.battery.usableKwh.toFixed(1)} kWh usable battery.
          The design serves {(dispatch.loadKwhDay + dispatch.evKwhDay).toFixed(1)} kWh on the assessed day while importing{" "}
          {dispatch.gridImportKwhDay.toFixed(1)} kWh from the grid.
          {sizing && ` The indicative turnkey cost including VAT is ${moneyMajor(sizing.cost.total, currency)}.`}
        </p>
      </section>

      <section>
        <h2>How your system performs day to day</h2>
        <p>
          The chart below shows how solar generation, site demand, and battery state of charge interact across a typical 24-hour day.
          Solar peaks in the middle of the day; the battery stores surplus energy and releases it in the evening.
        </p>
        <ProposalCharts
          hours={outputs.hours}
          financial={financial}
          financialInputs={inputs.financial}
          pvDegradationFracPerYear={inputs.pv.degradationFracPerYear}
          currency={currency}
          minorUnitExponent={exponent}
        />
      </section>

      <section>
        <h2>Your energy story</h2>
        <div className="energy-donut-grid">
          <EnergyDonut
            title="How demand was supplied"
            centre={`${(renewable ?? 0).toFixed(0)}% renewable`}
            slices={insights.demandSupply}
          />
          <EnergyDonut
            title="Where solar energy went"
            centre={`${(dispatch.selfConsumptionFrac === null ? 0 : dispatch.selfConsumptionFrac * 100).toFixed(0)}% on site`}
            slices={insights.solarDestination}
          />
        </div>
        <p className="report-note">
          Battery is shown as a delivery path. It stores energy generated or imported earlier and is not counted as a separate original source.
        </p>
      </section>

      <section>
        <h2>Commercial value</h2>
        {financial.baselineCostDayMinor > 0 ? (
          <table className="report-table">
            <tbody>
              <tr><th>Estimated first-year saving</th><td>{moneyMinor(financial.savingsYear1Minor, currency)}</td></tr>
              <tr><th>Simple payback</th><td>{financial.simplePaybackYears === null ? "Not reached within the entered assumptions" : `${financial.simplePaybackYears.toFixed(1)} years`}</td></tr>
              <tr><th>Net present value</th><td>{moneyMinor(financial.npvMinor, currency)}</td></tr>
              <tr><th>Internal rate of return</th><td>{financial.irrFrac === null ? "Not available" : `${(financial.irrFrac * 100).toFixed(1)}%`}</td></tr>
              <tr><th>Levelized cost of energy</th><td>{financial.lcoeMinorPerKwh === null ? "Not available" : `${moneyMinor(Math.round(financial.lcoeMinorPerKwh), currency)}/kWh`}</td></tr>
              <tr><th>Lifetime saving</th><td>{moneyMinor(financial.lifetimeSavingsMinor, currency)}</td></tr>
            </tbody>
          </table>
        ) : (
          <p>Financial benefits are not shown because a sourced tariff and complete commercial assumptions were not entered.</p>
        )}
      </section>

      <section>
        <h2>Resilience and electric mobility</h2>
        <p>
          The battery operated between {(dispatch.minSocFrac * 100).toFixed(0)}% and {(dispatch.maxSocFrac * 100).toFixed(0)}% state of charge.
          The assessed EV schedule received {dispatch.evKwhDay.toFixed(1)} kWh, with {dispatch.evUnservedKwhDay.toFixed(1)} kWh unable to fit within the entered charging windows.
          Unserved site demand was {dispatch.unservedKwhDay.toFixed(1)} kWh.
        </p>
      </section>

      {sizing ? (
        <section>
          <h2>System specification and indicative cost</h2>
          <p>
            The table below shows the selected equipment and an indicative turnkey cost. Prices are sourced from the SafariCharge component catalog
            and are expressed in {currency}. This is an estimate for planning purposes; a contractor quotation will reflect actual site conditions.
          </p>
          <QuotationTable sizing={sizing} currency={currency} />
        </section>
      ) : null}

      <section>
        <h2>Delivery plan</h2>
        <ol>
          <li>Confirm site loads, roof or land area, switchgear and cable routes.</li>
          <li>Validate the selected modules, inverter, battery and EV equipment against local standards.</li>
          <li>Issue the final engineering design, bill of quantities, programme and commercial offer.</li>
          <li>Install, commission, train the client team and verify performance.</li>
        </ol>
      </section>

      <section>
        <h2>Important assumptions</h2>
        <p>
          This proposal uses {inputs.solarResource.peakSunHours} peak sun hours from {inputs.solarResource.source} ({inputs.solarResource.datasetVersion}),
          a representative hourly demand profile and the entered tariff. Results are deterministic for run {run.id}.
          They are estimates, not a guarantee of future weather, consumption, tariffs or equipment availability.
        </p>
        {outputs.warnings.length > 0 && (
          <ul>
            {outputs.warnings.map((warning) => (
              <li key={warning.code}><strong>{warning.severity}:</strong> {warning.message}</li>
            ))}
          </ul>
        )}
      </section>

      <footer className="proposal-next">
        <h2>Recommended next step</h2>
        <p>Schedule a technical site survey to turn this assessed configuration into an installation-ready design and commercial quotation.</p>
        <p className="report-note">
          Generated from immutable run {run.id} by {run.engineName} v{run.engineVersion}.
          Full engineering details, cable schedule, and BOM with data confidence levels are available in the engineering report.
        </p>
      </footer>
    </main>
  );
}
