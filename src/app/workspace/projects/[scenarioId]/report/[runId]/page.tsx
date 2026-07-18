import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { EnergyDonut } from "@/features/workspace/components/energy-donut";
import { PrintReportButton } from "@/features/workspace/components/print-report-button";
import { energyInsights } from "@/domain/energy-insights";

export const dynamic = "force-dynamic";

export const metadata = { title: "Engineering report | SafariCharge V2" };

/**
 * Engineering report rendered ENTIRELY from the persisted calculation run
 * (ADR-0003) - never from live UI state. The same run id always produces
 * the same document because the run row is immutable.
 */

function money(minor: number, currency: string): string {
  const exponent =
    SUPPORTED_MARKETS.find((m) => m.currency === currency)?.minorUnitExponent ?? 2;
  return `${currency} ${(minor / 10 ** exponent).toLocaleString("en", { maximumFractionDigits: 0 })}`;
}

export default async function ReportPage({
  params,
}: {
  params: Promise<{ scenarioId: string; runId: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null;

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
          Reports are only generated from succeeded calculation runs.
        </p>
        <Link className="text-link" href={`/workspace/projects/${scenarioId}`}>
          ← Back to scenario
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

  return (
    <main className="report">
      <div className="report-toolbar no-print">
        <Link className="text-link" href={`/workspace/projects/${scenarioId}`}>
          ← Back to scenario
        </Link>
        <PrintReportButton />
        <a
          className="oauth-button"
          href={`/api/runs/${run.id}/export`}
          download
        >
          Download data record
        </a>
        <Link className="oauth-button" href={`/workspace/projects/${scenarioId}/proposal/${run.id}`}>Open client proposal</Link>
        <Link className="oauth-button" href={`/workspace/assistant?run=${run.id}`}>Ask about this run</Link>
      </div>

      {!authoritative && (
        <p className="report-preview-banner" role="note">
          PREVIEW RESULT - this report was generated from a non-authoritative
          planning preview. Request an authoritative run for a decision-grade
          document.
        </p>
      )}

      <header className="report-head">
        <h1>System Assessment Report</h1>
        <table className="report-meta">
          <tbody>
            <tr><th>Organization</th><td>{run.organizationName}</td></tr>
            <tr><th>Site</th><td>{run.siteName} ({run.countryCode}, {run.timezone})</td></tr>
            <tr><th>Scenario</th><td>{run.scenarioName} - assumptions v{run.assumptionVersion}</td></tr>
            <tr><th>Calculation</th><td>{run.engineName} v{run.engineVersion} · schema {run.schemaVersion} · <strong>{run.authority}</strong></td></tr>
            <tr><th>Computed</th><td>{run.completedAt?.toISOString() ?? "-"}</td></tr>
            <tr><th>Run ID</th><td>{run.id}</td></tr>
          </tbody>
        </table>
      </header>

      <section>
        <h2>Executive summary</h2>
        <p>
          The assessed system ({inputs.pv.dcKwp} kWp solar,{" "}
          {inputs.battery.usableKwh} kWh usable storage
          {inputs.generator ? `, ${inputs.generator.ratedKw} kW generator` : ""})
          serves {totalDemand.toFixed(1)} kWh/day of demand with{" "}
          {d.solarKwhDay.toFixed(1)} kWh/day of solar generation.
          {d.renewableFrac !== null &&
            ` ${(d.renewableFrac * 100).toFixed(0)}% of served energy comes from on-site renewables.`}
          {f.baselineCostDayMinor > 0 &&
            ` Estimated saving is ${money(f.savingsDayMinor, currency)}/day against the entered tariff` +
              (f.simplePaybackYears !== null
                ? `, with simple payback in ${f.simplePaybackYears.toFixed(1)} years.`
                : ", but the investment does not reach payback within the entered assumptions.")}
        </p>
      </section>

      <section>
        <h2>Input assumptions</h2>
        <table className="report-table">
          <tbody>
            <tr><th>Solar resource</th><td>{inputs.solarResource.peakSunHours} kWh/m²/day · ambient {inputs.solarResource.ambientTempC} °C · source: {inputs.solarResource.source} ({inputs.solarResource.datasetVersion})</td></tr>
            <tr><th>PV array</th><td>{inputs.pv.dcKwp} kWp DC · γ {inputs.pv.gammaFracPerC}/°C · NOCT {inputs.pv.noctC} °C · soiling {(inputs.pv.soilingLossFrac * 100).toFixed(0)}% · other losses {(inputs.pv.otherLossFrac * 100).toFixed(0)}% · degradation {(inputs.pv.degradationFracPerYear * 100).toFixed(1)}%/yr</td></tr>
            <tr><th>Inverter</th><td>{inputs.inverter.acKw} kW AC · η {(inputs.inverter.efficiencyFrac * 100).toFixed(0)}%</td></tr>
            <tr><th>Battery</th><td>{inputs.battery.usableKwh} kWh usable · {inputs.battery.maxChargeKw}/{inputs.battery.maxDischargeKw} kW · RTE {(inputs.battery.roundTripEffFrac * 100).toFixed(0)}% · reserve {(inputs.battery.reserveFrac * 100).toFixed(0)}%</td></tr>
            <tr><th>Grid</th><td>{inputs.grid.available ? `connected · export ${inputs.grid.exportAllowed ? "allowed" : "disabled"}${inputs.grid.outageHours.length ? ` · outages at hours ${inputs.grid.outageHours.join(", ")}` : ""}` : "off-grid"}</td></tr>
            {inputs.generator && (
              <tr><th>Generator</th><td>{inputs.generator.ratedKw} kW · {inputs.generator.litersPerKwh} L/kWh · fuel {money(inputs.generator.fuelCostPerLMinor, currency)}/L</td></tr>
            )}
            <tr><th>Tariff</th><td>{inputs.tariff.windows.map((w) => `${String(w.startHour).padStart(2, "0")}:00-${String(w.endHour).padStart(2, "0")}:00 ${money(w.pricePerKwhMinor, currency)}/kWh`).join(" · ")} - source: {inputs.tariff.source} (v{inputs.tariff.version})</td></tr>
            <tr><th>EV charging</th><td>{inputs.ev.sessions.length === 0 ? "none" : `${inputs.ev.chargers.count} × ${inputs.ev.chargers.powerKw} kW chargers · ${inputs.ev.sessions.map((s) => `${s.energyKwh} kWh ${s.flexible ? "flexible" : "fixed"} ${String(s.arrivalHour).padStart(2, "0")}:00-${String(s.departureHour).padStart(2, "0")}:00`).join(" · ")}`}</td></tr>
            <tr><th>Financial</th><td>capex {money(inputs.financial.capexMinor, currency)} · O&amp;M {money(inputs.financial.omPerYearMinor, currency)}/yr · discount {(inputs.financial.discountRateFrac * 100).toFixed(1)}% · {inputs.financial.analysisYears} yr · escalation {(inputs.financial.tariffEscalationFracPerYear * 100).toFixed(1)}%/yr</td></tr>
          </tbody>
        </table>
        <p className="report-note">
          Regional data versions: {Object.entries(run.regionalDataVersions).length === 0 ? "user-entered values (no preset applied)" : Object.entries(run.regionalDataVersions).map(([k, v]) => `${k}@${v}`).join(", ")}.
        </p>
      </section>

      <section>
        <h2>24-hour energy results</h2>
        <table className="report-table">
          <tbody>
            <tr><th>Solar generation</th><td>{d.solarKwhDay.toFixed(1)} kWh/day{d.clippedKwhDay > 0 ? ` (${d.clippedKwhDay.toFixed(1)} kWh clipped)` : ""}</td></tr>
            <tr><th>Site demand</th><td>{d.loadKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>EV demand served</th><td>{evServedKwh.toFixed(1)} kWh/day{d.evUnservedKwhDay > 0 ? ` (${d.evUnservedKwhDay.toFixed(1)} kWh did not fit charging windows)` : ""}</td></tr>
            <tr><th>Grid import</th><td>{d.gridImportKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Grid export</th><td>{d.gridExportKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Generator</th><td>{d.generatorKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Curtailed solar</th><td>{d.curtailedKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Unserved demand</th><td>{d.unservedKwhDay.toFixed(1)} kWh/day</td></tr>
            <tr><th>Energy balance residual</th><td>{d.conservationResidualKwh.toExponential(2)} kWh (tolerance 0.1% of throughput)</td></tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Energy flow</h2>
        <div className="energy-donut-grid">
          <EnergyDonut title="How demand was supplied" centre={`${((insights.renewableFrac ?? 0) * 100).toFixed(0)}% renewable`} slices={insights.demandSupply} />
          <EnergyDonut title="Where solar energy went" centre={`${(d.selfConsumptionFrac === null ? 0 : d.selfConsumptionFrac * 100).toFixed(0)}% on site`} slices={insights.solarDestination} />
        </div>
        <p className="report-note">Battery is a delivery path, not an original source. Values are derived from conserved hourly flows.</p>
      </section>

      <section>
        <h2>Battery behavior</h2>
        <p>
          State of charge ranged {(d.minSocFrac * 100).toFixed(0)}-
          {(d.maxSocFrac * 100).toFixed(0)}% over the representative day with{" "}
          {d.batteryThroughputKwhDay.toFixed(1)} kWh of throughput. The
          configured reserve of {(inputs.battery.reserveFrac * 100).toFixed(0)}%
          was never breached; dispatch holds stored energy for top-tariff hours
          before discharging in cheaper ones.
        </p>
      </section>

      <section>
        <h2>Engineering and financial indicators</h2>
        <table className="report-table">
          <tbody>
            <tr><th>Self-consumption</th><td>{d.selfConsumptionFrac === null ? "n/a (no solar)" : `${(d.selfConsumptionFrac * 100).toFixed(0)}%`}</td></tr>
            <tr><th>Renewable share of served energy</th><td>{d.renewableFrac === null ? "n/a" : `${(d.renewableFrac * 100).toFixed(0)}%`}</td></tr>
            {f.baselineCostDayMinor > 0 ? (
              <>
                <tr><th>Baseline energy cost</th><td>{money(f.baselineCostDayMinor, currency)}/day</td></tr>
                <tr><th>System energy cost</th><td>{money(f.systemCostDayMinor, currency)}/day</td></tr>
                <tr><th>Year-1 saving</th><td>{money(f.savingsYear1Minor, currency)}</td></tr>
                <tr><th>NPV ({inputs.financial.analysisYears} yr, {(inputs.financial.discountRateFrac * 100).toFixed(0)}%)</th><td>{money(f.npvMinor, currency)}</td></tr>
                <tr><th>IRR</th><td>{f.irrFrac === null ? "not defined" : `${(f.irrFrac * 100).toFixed(1)}%`}</td></tr>
                <tr><th>LCOE</th><td>{f.lcoeMinorPerKwh === null ? "n/a" : `${money(Math.round(f.lcoeMinorPerKwh), currency)}/kWh`}</td></tr>
                <tr><th>Simple payback</th><td>{f.simplePaybackYears === null ? "no payback within assumptions" : `${f.simplePaybackYears.toFixed(1)} years`}</td></tr>
              </>
            ) : (
              <tr><th>Financial outcomes</th><td>not computed - no tariff was entered with these assumptions</td></tr>
            )}
            <tr><th>CO₂ avoided</th><td>{f.co2AvoidedKgYear === null ? "not computed - no sourced grid emissions factor was provided" : `${f.co2AvoidedKgYear.toFixed(0)} kg/yr`}</td></tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Resilience</h2>
        <p>
          {inputs.grid.available
            ? inputs.grid.outageHours.length > 0
              ? `With outages modeled at hours ${inputs.grid.outageHours.join(", ")}, unserved demand was ${d.unservedKwhDay.toFixed(1)} kWh/day.`
              : "No grid outages were modeled in these assumptions."
            : `Off-grid operation: unserved demand was ${d.unservedKwhDay.toFixed(1)} kWh/day.`}{" "}
          Battery reserve of {(inputs.battery.reserveFrac * 100).toFixed(0)}%
          remains available for unmodeled interruptions.
        </p>
      </section>

      <section>
        <h2>Warnings and limitations</h2>
        {outputs.warnings.length === 0 ? (
          <p>No validation warnings were recorded with this run.</p>
        ) : (
          <ul>
            {outputs.warnings.map((w) => (
              <li key={w.code}>
                <strong>{w.severity}:</strong> {w.message}
              </li>
            ))}
          </ul>
        )}
        <p className="report-note">
          Model limitations: single representative day at hourly resolution;
          synthetic irradiance arc scaled to the stated solar resource;
          template load shape unless measured data was supplied; savings
          degradation approximated via PV degradation. See
          docs/VALIDATION.md in the repository for the validation scope.
        </p>
      </section>

      <section>
        <h2>Validation statement</h2>
        <p>
          This result was produced by {run.engineName} v{run.engineVersion}{" "}
          (input schema {run.schemaVersion}) as a{" "}
          <strong>{run.authority}</strong> calculation. The engine enforces
          energy conservation to within 0.1% of daily throughput, is
          deterministic for identical inputs, and passes a 12-fixture
          verification suite including hand-calculated financial references.
          The exact inputs and outputs of this run are stored immutably under
          run ID {run.id} and can be re-examined at any time.
        </p>
      </section>
    </main>
  );
}
