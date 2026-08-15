import Link from "next/link";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { getWorkspaceContext, listPortfolioRuns } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";

export const dynamic = "force-dynamic";
export const metadata = { title: "Portfolio | SafariCharge V2.1" };

export default async function PortfolioPage() {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null;
  const result = await safeQuery("portfolio runs", () =>
    listPortfolioRuns(organization.id),
  );
  if (!result.ok) return <DegradedNotice />;

  const runs = result.data;
  const totals = runs.reduce(
    (total, run) => ({
      solarKwhDay: total.solarKwhDay + run.outputs.dispatch.solarKwhDay,
      demandKwhDay:
        total.demandKwhDay +
        run.outputs.dispatch.loadKwhDay +
        run.outputs.dispatch.evKwhDay,
      gridImportKwhDay:
        total.gridImportKwhDay + run.outputs.dispatch.gridImportKwhDay,
      co2AvoidedKgYear:
        total.co2AvoidedKgYear + (run.outputs.financial.co2AvoidedKgYear ?? 0),
    }),
    { solarKwhDay: 0, demandKwhDay: 0, gridImportKwhDay: 0, co2AvoidedKgYear: 0 },
  );

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> Portfolio</p>
        <h1>One view across every site.</h1>
        <p className="ws-muted">
          Each total uses the latest completed assessment for each saved option.
          Options without a completed assessment are omitted.
        </p>
      </header>

      <section className="ws-stats" aria-label="Portfolio totals">
        <article><strong>{runs.length}</strong><span>assessed options</span></article>
        <article><strong>{totals.solarKwhDay.toFixed(0)}</strong><span>solar kWh/day</span></article>
        <article><strong>{totals.co2AvoidedKgYear.toFixed(0)}</strong><span>kg CO2 avoided/year</span></article>
      </section>

      {runs.length === 0 ? (
        <section className="ws-empty">
          <h2>No completed portfolio assessments yet.</h2>
          <p className="ws-muted">Complete a saved project option to include it here.</p>
          <Link className="text-link" href="/workspace/projects">View projects</Link>
        </section>
      ) : (
        <div className="compare-table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th scope="col">Project option</th>
                <th scope="col">Project</th>
                <th scope="col">Solar kWh/day</th>
                <th scope="col">Demand kWh/day</th>
                <th scope="col">Grid kWh/day</th>
                <th scope="col">Renewable</th>
                <th scope="col">Assessment</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.scenarioId}>
                  <th scope="row">
                    <Link href={`/workspace/projects/${run.scenarioId}`}>
                      {run.scenarioName}
                    </Link>
                  </th>
                  <td>{run.siteName} ({run.countryCode})</td>
                  <td>{run.outputs.dispatch.solarKwhDay.toFixed(1)}</td>
                  <td>{(run.outputs.dispatch.loadKwhDay + run.outputs.dispatch.evKwhDay).toFixed(1)}</td>
                  <td>{run.outputs.dispatch.gridImportKwhDay.toFixed(1)}</td>
                  <td>{run.outputs.dispatch.renewableFrac === null ? "-" : `${(run.outputs.dispatch.renewableFrac * 100).toFixed(0)}%`}</td>
                  <td>{run.authority}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
