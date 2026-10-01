import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { getWaterWorkspace } from "@/features/water/queries";
import { BoreholeForm, EnableWaterForm, TestPumpingForm } from "@/features/water/components/water-forms";
import { PumpingPlanner } from "@/features/water/components/pumping-planner";

export const dynamic = "force-dynamic";
export const metadata = { title: "Water & Pumping" };

export default async function WaterPage({
  searchParams,
}: {
  searchParams: Promise<{ site?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!organization) redirect("/auth/sign-in");
  const result = await safeQuery("water workspace", () => getWaterWorkspace(organization.id));
  if (!result.ok) return <main><DegradedNotice /></main>;
  const { sites, tests } = result.data;
  const enabledSites = sites.filter((site) => site.enabled);
  // Opened from a project card: show that project's boreholes first, with
  // a way back to the full list.
  const { site: siteFilter } = await searchParams;
  const filterSite = siteFilter ? sites.find((site) => site.id === siteFilter) : undefined;
  const boreholes = filterSite
    ? result.data.boreholes.filter((item) => item.siteId === filterSite.id)
    : result.data.boreholes;
  const canWrite = organization.role !== "viewer";

  return (
    <main>
      <header className="ws-header water-header">
        <div>
          <p className="eyebrow">
            <span /> Water & Pumping 
            <span className="water-release-badge" style={{ marginLeft: "12px", border: "none", padding: "4px 8px" }}>V2.1 · Planning</span>
          </p>
          <h1>Water-energy intelligence.</h1>
          <p className="ws-muted">Plan borehole production, pumping energy and storage without mixing predictions with field measurements.</p>
        </div>
      </header>

      {sites.length === 0 ? (
        <section className="ws-empty">
          <h2>Add a site first.</h2>
          <p className="ws-muted">Water & Pumping is an optional site module. Create a site under Projects before enabling it.</p>
        </section>
      ) : enabledSites.length === 0 ? (
        <section className="ws-card">
          <h2>Enable Water & Pumping</h2>
          <p className="ws-muted">Existing V2 sites are unchanged. Enable the module only where water infrastructure is present.</p>
          {canWrite ? <EnableWaterForm sites={sites} /> : <p className="ws-muted">Ask an organization member to enable this module.</p>}
        </section>
      ) : (
        <>
          <section className="ws-card">
            <div className="water-section-head">
              <div>
                <p className="eyebrow"><span /> Asset foundation</p>
                <h2>Borehole passports</h2>
                {filterSite && (
                  <p className="ws-muted">
                    Showing {filterSite.name} only. <Link href="/workspace/water">Show all projects</Link>
                  </p>
                )}
              </div>
              {canWrite && boreholes.length > 0 && (
                <details>
                  <summary>Add borehole</summary>
                  <BoreholeForm sites={enabledSites} />
                </details>
              )}
            </div>
            {boreholes.length === 0 ? (
              <div style={{ textAlign: "center", padding: "56px 24px", background: "var(--surface-muted)", borderRadius: "12px", marginTop: "16px" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: "18px", fontFamily: "var(--font-display)" }}>No boreholes registered</h3>
                <p className="ws-muted" style={{ marginBottom: "24px", maxWidth: "400px", marginInline: "auto" }}>Create the first passport to begin tracking expected yield and field tests.</p>
                {canWrite && (
                  <details style={{ display: "inline-block" }}>
                    <summary className="primary-button" style={{ display: "inline-flex", cursor: "pointer", listStyle: "none" }}>+ Add borehole</summary>
                    <div style={{ textAlign: "left", marginTop: "16px" }}>
                      <BoreholeForm sites={enabledSites} />
                    </div>
                  </details>
                )}
              </div>
            ) : (
              <div className="water-asset-grid">
                {boreholes.map((item) => (
                  <Link key={item.id} href={`/workspace/water/${item.id}`} className="water-asset-card-link">
                    <article>
                      <header>
                        <div>
                          <small>{item.assetCode}</small>
                          <h3>{item.name}</h3>
                        </div>
                        <span className="ws-badge">{item.status}</span>
                      </header>
                      <p>{item.siteName}{item.countyRegion ? ` · ${item.countyRegion}` : ""}</p>
                      <dl>
                        <div><dt>Drilled depth</dt><dd>{item.drilledDepthM == null ? "Not recorded" : `${item.drilledDepthM} m`}</dd></div>
                        <div><dt>Safe yield</dt><dd>{item.safeDesignYieldM3H != null ? `${item.safeDesignYieldM3H} m³/h` : item.testedYieldM3H != null ? `${item.testedYieldM3H} m³/h (tested)` : "Awaiting test"}</dd></div>
                        <div><dt>Daily demand</dt><dd>{item.demandM3Day != null ? `${item.demandM3Day.toFixed(1)} m³/day` : "Not set"}</dd></div>
                        <div><dt>Use</dt><dd>{item.intendedUse}</dd></div>
                      </dl>
                    </article>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {boreholes.length > 0 && (
            <section className="ws-card">
              <div className="water-section-head">
                <div>
                  <p className="eyebrow"><span /> Field record</p>
                  <h2>Test pumping - recent</h2>
                </div>
                {canWrite && (
                  <details>
                    <summary>Record test</summary>
                    <TestPumpingForm boreholes={boreholes} />
                  </details>
                )}
              </div>
              {tests.length === 0 ? (
                <p className="ws-muted">No test-pumping records. Open a borehole passport to record tests.</p>
              ) : (
                <div className="water-table-wrap">
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th>Date</th><th>Discharge</th><th>SWL</th><th>PWL</th><th>Drawdown</th><th>Specific capacity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tests.slice(0, 10).map((test) => (
                        <tr key={test.id}>
                          <td>{test.testDate}</td>
                          <td>{test.pumpingRateM3H.toFixed(2)} m³/h</td>
                          <td>{test.staticWaterLevelM.toFixed(2)} m</td>
                          <td>{test.pumpingWaterLevelM.toFixed(2)} m</td>
                          <td>{test.drawdownM.toFixed(2)} m</td>
                          <td>{test.specificCapacityM3HPerM.toFixed(2)} m³/h/m</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="ws-card">
            <p className="eyebrow"><span /> Engineering planning</p>
            <h2>Pump energy & TDH calculator</h2>
            <PumpingPlanner />
          </section>
        </>
      )}
    </main>
  );
}
