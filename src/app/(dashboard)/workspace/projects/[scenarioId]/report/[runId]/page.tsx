import { effectivePlan } from "@/lib/billing/plans";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { EnergyDonut } from "@/features/workspace/components/energy-donut";
import { PrintReportButton } from "@/features/workspace/components/print-report-button";
import { DocumentToolbar } from "@/features/workspace/components/document-toolbar";
import { FoldSectionsOnPhone, ReportSection } from "@/features/workspace/components/report-section";
import { optionLabel } from "@/features/workspace/option-label";
import { BomDetails } from "@/features/workspace/components/bom-details";
import { ReportMultiDayOutlook } from "@/features/workspace/components/report-multi-day-outlook";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { energyInsights } from "@/domain/energy-insights";
import { MONTH_NAMES } from "@/domain/solar-resource";
import { calculationOutdated, outdatedCalculationNotice } from "@/domain/calculation-currency";
import { shadingLossFrac } from "@/domain/shading";
import { SolarProvenanceBadge } from "@/features/workspace/components/solar-provenance-badge";
import { formatMoneyMinor } from "@/lib/format";
import { reportEquipmentFreshness } from "@/features/workspace/equipment-context";
import { ResultsDashboard } from "@/features/workspace/components/results-dashboard";
import { DispatchHeatmap } from "@/features/workspace/components/dispatch-heatmap";
import { DocumentExportControls } from "@/features/workspace/components/document-export-controls";
import { SolarScienceSummary } from "@/features/workspace/components/solar-science-summary";
import { SolarMonitoringUpload } from "@/features/workspace/components/solar-monitoring-upload";

export const dynamic = "force-dynamic";

export const metadata = { title: "Your system report" };

function money(minor: number, currency: string): string {
  const market = SUPPORTED_MARKETS.find((item) => item.currency === currency);
  return formatMoneyMinor(
    minor,
    currency,
    market?.minorUnitExponent ?? 2,
    market?.countryCode,
  );
}

const SOURCE_WORDS: Record<string, string> = {
  "monthly-representative-days": "a typical day for each month",
  "representative-day-repeat": "one typical day repeated",
};
function plainSource(value: string) {
  return SOURCE_WORDS[value] ?? value.replaceAll("-", " ");
}
function kwh1(value: number) {
  return value.toLocaleString("en", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export default async function ReportPage({
  params,
}: {
  params: Promise<{ scenarioId: string; runId: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const { scenarioId, runId } = await params;
  const runResult = await safeQuery("report run record", () =>
    getRunRecord(organization.id, runId),
  );
  if (!runResult.ok) return <DegradedNotice />;
  const run = runResult.data;
  if (!run || run.scenarioId !== scenarioId) notFound();
  if (run.status !== "succeeded" || !run.outputs) {
    return (
      <main className="ws-header">
        <h1>No report available.</h1>
        <p className="ws-muted">
          A report appears here once the calculation for this option finishes. Go back to the option to calculate it or check its progress.
        </p>
        <Link className="text-link" href={`/workspace/projects/${scenarioId}`}>
          ← Back to option
        </Link>
      </main>
    );
  }

  const { inputs, outputs } = run;
  const d = outputs.dispatch;
  const f = outputs.financial;
  const currency = inputs.site.currency;
  const authoritative = run.authority === "authoritative";
  const evServedKwh = d.evKwhDay;
  const totalDemand = d.loadKwhDay + d.evKwhDay + d.evUnservedKwhDay;
  const insights = energyInsights(outputs);
  const sizing = inputs.engineeringSizing ?? null;
  // Catalog prices can be edited after a run is computed, which leaves the
  // costs below reflecting the catalog as it stood at computation time.
  const catalogFreshness = await reportEquipmentFreshness(organization.id, run.countryCode, run.createdAt);
  const catalogEditedAt = catalogFreshness.editedAt;
  const pricesChangedSinceRun = catalogFreshness.changed;
  const flatAnnualSolarKwh = d.solarKwhDay * 365;
  const seasonalityFrac =
    outputs.annual && flatAnnualSolarKwh > 0
      ? outputs.annual.annual.solarKwh / flatAnnualSolarKwh
      : null;

  return (
    <main className="report">
      <DocumentToolbar
        primary={{ label: "Open proposal", href: `/workspace/projects/${scenarioId}/proposal/${run.id}` }}
        items={[
          ...(effectivePlan(organization) !== "free"
            ? [
                { label: "Download Word", href: `/api/runs/${run.id}/export/docx`, download: true },
                { label: "Download PDF", href: `/api/runs/${run.id}/export/pdf`, download: true },
              ]
            : [
                { label: "Word document", href: "/workspace/subscription", pro: true },
                { label: "PDF document", href: "/workspace/subscription", pro: true },
              ]),
          { label: "Download data (JSON)", href: `/api/runs/${run.id}/export`, download: true },
          { label: "Ask StimaPulse AI about this report", href: `?ai=true&run=${run.id}`, scroll: false },
          { label: "Back to the project", href: `/workspace/projects/${scenarioId}` },
        ]}
        extra={<PrintReportButton />}
      />
      <DocumentExportControls runId={run.id} />
      <FoldSectionsOnPhone />

      <div className="no-print">
        <ProjectJourney
          scenarioId={scenarioId}
          projectName={run.scenarioName}
          siteName={run.siteName}
          stage="recommendation"
          proposalRunId={run.id}
        />
      </div>

      {!authoritative && (
        <p className="report-preview-banner" role="note">
          Quick estimate. This report comes from a preview made in your browser. Calculate the saved option before making a purchasing decision.
        </p>
      )}

      {calculationOutdated(run.engineVersion) && (
        <p className="report-preview-banner" role="alert">{outdatedCalculationNotice(run.engineVersion)}</p>
      )}

      {catalogFreshness.unavailable && <p className="report-preview-banner" role="note">Current equipment pricing could not be checked. This report still uses its saved equipment and price snapshot.</p>}
      {pricesChangedSinceRun && (
        <p className="report-preview-banner" role="note">
          Equipment prices have changed. The catalog was edited on{" "}
          {new Date(catalogEditedAt!).toISOString().slice(0, 10)}, after this
          report was computed. Costs below reflect the prices in force at
          computation time. Re-run the assessment for current pricing.
        </p>
      )}

      <header className="report-head">
        <p className="eyebrow">{run.authority === "authoritative" ? "Final assessment" : "Quick estimate"}</p>
        <h1>Your system report</h1>
        <p className="report-head-line">{optionLabel(run.siteName, run.scenarioName)} · calculated {run.completedAt?.toISOString().slice(0, 10) ?? "-"}</p>
        <p className="report-head-summary">
          {run.inputs.solarResource.study?.locationConfirmed
            ? "Hour-by-hour simulation with the site's own weather study, and the financial projection. Ready for installer procurement and client review."
            : "Hour-by-hour simulation using the seasonal sunshine estimate for the area, and the financial projection. Draw the site on the map in the Studio for a site-specific weather study."}
        </p>
      </header>

      <aside className="report-next-step-card no-print" aria-label="Next steps">
        <div className="report-next-step-content">
          <strong>Next step: Prepare client delivery</strong>
          <p>Review the proposal document to present to your client, or export the bill of materials for equipment suppliers.</p>
        </div>
        <div className="report-next-step-actions">
          <Link className="primary-button" href={`/workspace/projects/${scenarioId}/proposal/${run.id}`}>
            Open client proposal →
          </Link>
        </div>
      </aside>

      <ResultsDashboard inputs={inputs} outputs={outputs} />
      <DispatchHeatmap inputs={inputs} outputs={outputs} />
      <SolarScienceSummary outputs={outputs} />
      <SolarMonitoringUpload runId={runId} savedSummary={run.outputs?.measuredReadings} />

      <ReportSection title="Summary in words">
        <p>
          The proposed system configuration featuring {inputs.pv.dcKwp.toFixed(1)} kWp solar capacity and{" "}
          {inputs.battery.usableKwh.toFixed(1)} kWh usable battery storage
          {inputs.generator ? ` backed by a ${inputs.generator.ratedKw.toFixed(1)} kW generator` : ""}
          {" "}is assessed against {totalDemand.toFixed(1)} kWh/day of site energy demand with{" "}
          {d.solarKwhDay.toFixed(1)} kWh/day of clean solar generation.
          {` Unserved modelled demand is ${(d.unservedKwhDay + d.evUnservedKwhDay).toFixed(1)} kWh/day, including EV scheduling shortfalls.`}
          {d.renewableFrac !== null &&
            ` Approximately ${(d.renewableFrac * 100).toFixed(0)}% of total energy consumption is supplied by on-site renewable power.`}
          {f.baselineCostDayMinor > 0 &&
            ` Project financial modeling projects an estimated first-year saving of ${money(f.savingsYear1Minor, currency)}` +
              (f.simplePaybackYears !== null
                ? `, achieving simple payback within ${f.simplePaybackYears.toFixed(1)} years.`
                : ", with long-term commercial value across the operational lifecycle.")}
        </p>
      </ReportSection>

      <ReportSection title="The investment case" className="report-investment-case">
        <p>
          This system is designed to turn on-site energy demand into a more predictable operating cost while improving resilience. The modeled first-year saving is {money(f.savingsYear1Minor, currency)}, with lifetime savings of {money(f.lifetimeSavingsMinor, currency)} and a net present value of {money(f.npvMinor, currency)}.
        </p>
        <table className="report-table">
          <tbody>
            {f.baselineCostDayMinor > 0 && <tr><th>Daily energy cost</th><td>{money(f.baselineCostDayMinor, currency)} today, {money(f.systemCostDayMinor, currency)} with the system</td></tr>}
            <tr><th>Net present value</th><td>{money(f.npvMinor, currency)} over {inputs.financial.analysisYears} years at a {(inputs.financial.discountRateFrac * 100).toFixed(0)}% discount rate</td></tr>
            <tr><th>Simple payback</th><td>{f.simplePaybackYears === null ? "Not available from this run" : `${f.simplePaybackYears.toFixed(1)} years`}</td></tr>
            <tr><th>Internal rate of return</th><td>{f.irrFrac === null ? "Not available from this run" : `${(f.irrFrac * 100).toFixed(1)}%`}</td></tr>
            <tr><th>Levelized energy cost</th><td>{f.lcoeMinorPerKwh === null ? "Not available from this run" : `${money(f.lcoeMinorPerKwh, currency)} per kWh`}</td></tr>
            <tr><th>Renewable energy share</th><td>{d.renewableFrac === null ? "Not available from this run" : `${(d.renewableFrac * 100).toFixed(0)}%`}</td></tr>
            <tr><th>Annual avoided emissions</th><td>{f.co2AvoidedKgYear === null ? "No sourced emissions factor was supplied" : `${f.co2AvoidedKgYear.toLocaleString("en", { maximumFractionDigits: 0 })} kg CO2e`}</td></tr>
            <tr><th>Resilience result</th><td>{d.unservedKwhDay <= 0.001 ? "Modeled demand was served for the representative day" : `${d.unservedKwhDay.toFixed(1)} kWh/day remained unserved`}</td></tr>
          </tbody>
        </table>
        {f.baselineCostDayMinor <= 0 && <p className="report-note">No electricity price was entered, so savings, payback and returns were not calculated.</p>}
        <p className="report-note">These values are modeled results, not a guarantee. Procurement, tariffs, financing, installation conditions, and measured demand should be confirmed before investment approval.</p>
      </ReportSection>

      {outputs.outlook ? (
        <ReportMultiDayOutlook outlook={outputs.outlook} />
      ) : (
        <ReportSection title="The next few weeks" defaultOpen={false}>
          <p className="report-note">This legacy run predates persisted multi-day outlooks. Re-run the scenario to add reproducible 7, 14, 30, and 60-day charts.</p>
        </ReportSection>
      )}

      <ReportSection title="What we assumed (engineering assumptions)" defaultOpen={false}>
        <table className="report-table">
          <tbody>
            <tr><th>Solar resource</th><td><SolarProvenanceBadge source={inputs.solarResource.source} /> {inputs.solarResource.peakSunHours} peak sun hours (kWh/m²/day) · Daytime temperature: {inputs.solarResource.ambientTempC} °C · Source: {inputs.solarResource.source}{inputs.solarResource.monthlyPeakSunHours ? ` · Seasonal profile: ${inputs.solarResource.monthlyPeakSunHours.map((value, index) => `${MONTH_NAMES[index].slice(0, 3)} ${value.toFixed(1)}`).join(", ")}${inputs.solarResource.tiltDeg !== undefined ? ` at ${inputs.solarResource.tiltDeg}° tilt` : ""}` : ""}{inputs.pv.snowLossMonths.length > 0 ? ` · Snow derate ${(inputs.pv.snowLossFrac * 100).toFixed(0)}% (${inputs.pv.snowLossMonths.join(", ")})` : ""}{inputs.solarResource.shadeFactorByMonthHour ? ` · Rooftop shading: ${Math.round(shadingLossFrac(inputs.solarResource.shadeFactorByMonthHour, inputs.solarResource.monthlyPeakSunHours ?? []) * 100)}% annual loss` : ""}</td></tr>
            <tr><th>PV array</th><td>{inputs.pv.dcKwp.toFixed(1)} kWp DC · Soiling Loss: {(inputs.pv.soilingLossFrac * 100).toFixed(0)}% · System Losses: {(inputs.pv.otherLossFrac * 100).toFixed(0)}% · Annual Degradation: {(inputs.pv.degradationFracPerYear * 100).toFixed(1)}%/yr</td></tr>
            <tr><th>Inverter capacity</th><td>{inputs.inverter.acKw.toFixed(1)} kW AC · Efficiency: {(inputs.inverter.efficiencyFrac * 100).toFixed(0)}%</td></tr>
            <tr><th>Battery storage</th><td>{inputs.battery.usableKwh.toFixed(1)} kWh Usable · Max Charge/Discharge: {inputs.battery.maxChargeKw}/{inputs.battery.maxDischargeKw} kW · Round-Trip Efficiency: {(inputs.battery.roundTripEffFrac * 100).toFixed(0)}% · Reserve Threshold: {(inputs.battery.reserveFrac * 100).toFixed(0)}%</td></tr>
            <tr><th>Grid connection</th><td>{inputs.grid.available ? `Grid Connected · Export: ${inputs.grid.exportAllowed ? `Enabled${inputs.grid.exportLimitKw !== undefined ? ` (capped at ${inputs.grid.exportLimitKw.toFixed(1)} kW)` : ""}` : "Disabled"}${inputs.grid.outageHours.length ? ` · Scheduled Outages: Hours ${inputs.grid.outageHours.join(", ")}` : ""}` : "Off-Grid Standalone"}</td></tr>
            {inputs.generator && (
              <tr><th>Backup generator</th><td>{inputs.generator.ratedKw.toFixed(1)} kW · Consumption: {inputs.generator.litersPerKwh} L/kWh · Fuel Cost: {money(inputs.generator.fuelCostPerLMinor, currency)}/L</td></tr>
            )}
            <tr><th>Electricity tariff</th><td>{inputs.tariff.windows.map((w) => `${String(w.startHour).padStart(2, "0")}:00-${String(w.endHour).padStart(2, "0")}:00 @ ${money(w.pricePerKwhMinor, currency)}/kWh`).join(" · ")}{inputs.tariff.exportPricePerKwhMinor !== null ? ` · Export: ${money(inputs.tariff.exportPricePerKwhMinor, currency)}/kWh (${inputs.tariff.netting === "net-metering" ? "monthly net metering" : "feed-in credit"})` : ""}</td></tr>
            <tr><th>Electric vehicle charging</th><td>{inputs.ev.sessions.length === 0 ? "No active EV profile configured" : `${inputs.ev.chargers.count} × ${inputs.ev.chargers.powerKw} kW chargers · ${inputs.ev.sessions.map((s) => `${s.energyKwh} kWh ${s.flexible ? "flexible" : "fixed"} (${String(s.arrivalHour).padStart(2, "0")}:00-${String(s.departureHour).padStart(2, "0")}:00)`).join(" · ")}`}</td></tr>
            <tr><th>Financial assumptions</th><td>Capital Expenditure: {money(inputs.financial.capexMinor, currency)} · Annual O&amp;M: {money(inputs.financial.omPerYearMinor, currency)}/yr · Discount Rate: {(inputs.financial.discountRateFrac * 100).toFixed(1)}% over {inputs.financial.analysisYears} years</td></tr>
          </tbody>
        </table>
      </ReportSection>

      {sizing ? (
        <ReportSection title="Equipment list and cables" defaultOpen={false}>
          <BomDetails sizing={sizing} />
        </ReportSection>
      ) : (
        <ReportSection title="Equipment list and cables" defaultOpen={false}>
          <p className="report-note">
            This legacy calculation predates persisted engineering snapshots. Re-run the scenario to create a reproducible, versioned BOM; no replacement design has been inferred.
          </p>
        </ReportSection>
      )}

      <ReportSection title="A typical day" defaultOpen={false}>
        <table className="report-table">
          <tbody>
            <tr><th>Solar generation</th><td>{d.solarKwhDay.toFixed(1)} kWh/day{d.clippedKwhDay > 0 ? ` (${d.clippedKwhDay.toFixed(1)} kWh clipped by inverter limit)` : ""}</td></tr>
            <tr><th>Site base demand</th><td>{d.loadKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>EV charging demand</th><td>{evServedKwh.toFixed(1)} kWh/day{d.evUnservedKwhDay > 0 ? ` (${d.evUnservedKwhDay.toFixed(1)} kWh unserved due to window constraints)` : ""}</td></tr>
            <tr><th>Grid energy import</th><td>{d.gridImportKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Peak Import Demand (before battery)</th><td>{d.baselinePeakImportKw === undefined ? "-" : `${d.baselinePeakImportKw.toFixed(1)} kW`}</td></tr>
            <tr><th>Peak Import Demand (with battery)</th><td>{d.peakImportKw === undefined ? "-" : `${d.peakImportKw.toFixed(1)} kW`}</td></tr>
            {inputs.tariff.demandChargePerKwMinor !== undefined && d.demandChargeSavingMonthMinor !== undefined && (
              <tr><th>Demand Charge Saving (est.)</th><td>{money(d.demandChargeSavingMonthMinor, currency)}/month on the representative day</td></tr>
            )}
            <tr><th>Grid energy export</th><td>{d.gridExportKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Self-consumption ratio</th><td>{d.selfConsumptionFrac === null ? "N/A" : `${(d.selfConsumptionFrac * 100).toFixed(0)}%`}</td></tr>
            <tr><th>Generator contribution</th><td>{d.generatorKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Curtailed Solar{inputs.grid.exportLimitKw !== undefined ? " (export cap)" : ""}</th><td>{d.curtailedKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Unserved energy</th><td>{d.unservedKwhDay.toFixed(1)} kWh/day</td></tr>
          </tbody>
        </table>
      </ReportSection>

      <ReportSection title="Where your energy comes from and goes" defaultOpen={false}>
        <div className="energy-donut-grid">
          <EnergyDonut title="Demand Supply Sources" centre={`${((insights.renewableFrac ?? 0) * 100).toFixed(0)}% renewable`} slices={insights.demandSupply} />
          <EnergyDonut title="Solar Utilization Breakdown" centre={`${(d.selfConsumptionFrac === null ? 0 : d.selfConsumptionFrac * 100).toFixed(0)}% on site`} slices={insights.solarDestination} />
        </div>
        <p className="report-note">Values are derived from hourly dispatch flows. Battery storage acts as a delivery buffer for generated energy.</p>
      </ReportSection>

      {outputs.annual && (
        <ReportSection title="The whole year" defaultOpen={false}>
          <p className="report-note">
            {outputs.annual.metadata.intervalCount.toLocaleString()} hourly intervals were evaluated with battery state carried chronologically. Weather data: {plainSource(outputs.annual.metadata.provenance.weatherSource)}. Electricity use: {plainSource(outputs.annual.metadata.provenance.loadSource)}.
          </p>
          <table className="report-table">
            <tbody>
              <tr><th>Annual solar generation</th><td>{Math.round(outputs.annual.annual.solarKwh).toLocaleString("en")} kWh</td></tr>
              <tr><th>Annual demand charges</th><td>{outputs.annual.annual.demandChargeMinor > 0 ? `${money(outputs.annual.annual.demandChargeMinor, currency)} billed on monthly peak import` : "None"}</td></tr>
              <tr><th>Annual export credit</th><td>{outputs.annual.annual.exportCreditMinor > 0 ? money(outputs.annual.annual.exportCreditMinor, currency) : "None"}</td></tr>
              <tr><th>Annual self-consumption</th><td>{outputs.annual.annual.selfConsumptionFrac === null ? "N/A" : `${(outputs.annual.annual.selfConsumptionFrac * 100).toFixed(1)}%`}</td></tr>
              <tr><th>Annual curtailed energy</th><td>{Math.round(outputs.annual.annual.curtailedKwh).toLocaleString("en")} kWh{inputs.grid.exportLimitKw !== undefined ? ` (export capped at ${inputs.grid.exportLimitKw.toFixed(1)} kW)` : ""}</td></tr>
              <tr><th>Seasonality vs flat year-round</th><td>{seasonalityFrac === null ? "N/A" : `${(seasonalityFrac * 100).toFixed(0)}% of the representative day x 365${seasonalityFrac < 0.97 ? " - winter months produce less than the preview day" : seasonalityFrac > 1.03 ? " - peak months produce more than the preview day" : " - matches the representative day"}`}</td></tr>
              <tr><th>Annual grid import</th><td>{Math.round(outputs.annual.annual.gridImportKwh).toLocaleString("en")} kWh</td></tr>
              <tr><th>Annual generator energy</th><td>{Math.round(outputs.annual.annual.generatorKwh).toLocaleString("en")} kWh</td></tr>
              <tr><th>Annual unserved energy</th><td>{outputs.annual.annual.unservedKwh.toFixed(1)} kWh</td></tr>
              <tr><th>Modeled grid outages</th><td>{outputs.annual.annual.outageHours.toFixed(0)} hours</td></tr>
              <tr><th>Equivalent battery cycles</th><td>{outputs.annual.annual.equivalentBatteryCycles.toFixed(1)}</td></tr>
              <tr><th>Annual renewable fraction</th><td>{outputs.annual.annual.renewableFrac === null ? "N/A" : `${(outputs.annual.annual.renewableFrac * 100).toFixed(1)}%`}</td></tr>
              <tr><th>Discounted lifecycle cost</th><td>{money(outputs.annual.financial.discountedLifecycleCostMinor, currency)}</td></tr>
            </tbody>
          </table>
          {outputs.annual.months && (
            <div className="ws-scroll-x">
            <table className="report-table report-table-numbers">
              <caption>Monthly energy balance (kWh). Solar is AC output before storage losses; Load + EV is site use plus EV charging.</caption>
              <thead><tr><th>Month</th><th>Solar AC</th><th>Load + EV</th><th>Grid import</th><th>Grid export</th><th>Generator</th><th>Curtailment</th><th>Unserved</th></tr></thead>
              <tbody>{outputs.annual.months.map(month => <tr key={month.month}>
                <th>{MONTH_NAMES[month.month - 1]}</th><td>{kwh1(month.solarKwh)}</td><td>{kwh1(month.loadKwh + month.evKwh)}</td><td>{kwh1(month.gridImportKwh)}</td><td>{kwh1(month.gridExportKwh)}</td><td>{kwh1(month.generatorKwh)}</td><td>{kwh1(month.curtailedKwh)}</td><td>{kwh1(month.unservedKwh)}</td>
              </tr>)}</tbody>
            </table>
            {outputs.annual.months.some(month => month.demandChargeMinor > 0) && <table className="report-table report-table-numbers is-spaced">
              <caption>Monthly peak import and demand charges</caption>
              <thead>
                <tr><th>Month</th><th>Peak import</th><th>Demand charge</th></tr>
              </thead>
              <tbody>
                {outputs.annual.months.map((month) => (
                  <tr key={month.month}>
                    <td>{MONTH_NAMES[month.month - 1]}</td>
                    <td>{month.peakImportKw.toFixed(1)} kW</td>
                    <td>{month.demandChargeMinor > 0 ? money(month.demandChargeMinor, currency) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>}
            </div>
          )}
        </ReportSection>
      )}

      <ReportSection title="How the battery is used" defaultOpen={false}>
        <p>
          The battery state of charge operated smoothly between {(d.minSocFrac * 100).toFixed(0)}% and{" "}
          {(d.maxSocFrac * 100).toFixed(0)}% across the representative 24-hour cycle, delivering{" "}
          {d.batteryThroughputKwhDay.toFixed(1)} kWh/day of throughput. The safety reserve threshold of{" "}
          {(inputs.battery.reserveFrac * 100).toFixed(0)}% was preserved throughout operation, maintaining emergency backup capacity.
        </p>
      </ReportSection>

      <ReportSection title="How this was calculated" defaultOpen={false}>
        <table className="report-meta">
          <tbody>
            <tr><th>Organization</th><td>{run.organizationName}</td></tr>
            <tr><th>Site location</th><td>{run.siteName} ({run.countryCode}, {run.timezone})</td></tr>
            <tr><th>Option</th><td>{run.scenarioName} (version {run.assumptionVersion})</td></tr>
            <tr><th>Estimate</th><td><strong>{run.authority === "authoritative" ? "Final estimate" : "Quick estimate"}</strong>, calculated {run.completedAt?.toISOString().slice(0, 10) ?? "-"}</td></tr>
            <tr><th>Reference</th><td>{run.id}</td></tr>
          </tbody>
        </table>
        <p>
          This assessment for {run.siteName} was prepared using StimaPulse.
          All calculations enforce energy conservation principles. Authoritative runs include a chronological annual assessment; representative-day-derived annual inputs are labeled in their provenance and must not be mistaken for measured weather. This report is recorded under Data Record ID <strong>{run.id}</strong>. It is a software-modeled assessment, not an engineering certification or sign-off; a qualified engineer must review the design, site survey and equipment data before procurement or construction.
        </p>
      </ReportSection>
    </main>
  );
}
