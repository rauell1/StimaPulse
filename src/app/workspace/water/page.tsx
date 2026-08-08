import { getWorkspaceContext } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { getWaterWorkspace } from "@/features/water/queries";
import { BoreholeForm, EnableWaterForm, TestPumpingForm } from "@/features/water/components/water-forms";
import { PumpingPlanner } from "@/features/water/components/pumping-planner";

export const dynamic = "force-dynamic";
export const metadata = { title: "Water & Pumping | SafariCharge V2.1" };

export default async function WaterPage() {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!organization) return null;
  const result = await safeQuery("water workspace", () => getWaterWorkspace(organization.id));
  if (!result.ok) return <main><DegradedNotice /></main>;
  const { sites, boreholes, tests } = result.data;
  const enabledSites = sites.filter((site) => site.enabled);
  const canWrite = organization.role !== "viewer";

  return <main><header className="ws-header water-header"><div><p className="eyebrow"><span /> Water & Pumping</p><h1>Water-energy intelligence.</h1><p className="ws-muted">Plan borehole production, pumping energy and storage without mixing predictions with field measurements.</p></div><span className="water-release-badge">V2.1 · Planning</span></header>
    {sites.length === 0 ? <section className="ws-empty"><h2>Add a site first.</h2><p className="ws-muted">Water & Pumping is an optional site module. Create a site under Projects before enabling it.</p></section> : enabledSites.length === 0 ? <section className="ws-card"><h2>Enable Water & Pumping</h2><p className="ws-muted">Existing V2 sites are unchanged. Enable the module only where water infrastructure is present.</p>{canWrite ? <EnableWaterForm sites={sites} /> : <p className="ws-muted">Ask an organization member to enable this module.</p>}</section> : <>
      <section className="ws-card"><div className="water-section-head"><div><p className="eyebrow"><span /> Asset foundation</p><h2>Borehole passports</h2></div>{canWrite && <details><summary>Add borehole</summary><BoreholeForm sites={enabledSites} /></details>}</div>{boreholes.length === 0 ? <p className="ws-muted">No boreholes registered. Create the first passport; expected yield and tested yield remain separate.</p> : <div className="water-asset-grid">{boreholes.map((item) => <article key={item.id}><header><div><small>{item.assetCode}</small><h3>{item.name}</h3></div><span className="ws-badge">{item.status}</span></header><p>{item.siteName}{item.countyRegion ? ` · ${item.countyRegion}` : ""}</p><dl><div><dt>Drilled depth</dt><dd>{item.drilledDepthM == null ? "Not recorded" : `${item.drilledDepthM} m`}</dd></div><div><dt>Expected yield</dt><dd>{item.expectedYieldM3H == null ? "Not recorded" : `${item.expectedYieldM3H} m³/h`}</dd></div><div><dt>Tested yield</dt><dd>{item.testedYieldM3H == null ? "Awaiting test" : `${item.testedYieldM3H} m³/h`}</dd></div><div><dt>Use</dt><dd>{item.intendedUse}</dd></div></dl></article>)}</div>}</section>
      <section className="ws-card"><div className="water-section-head"><div><p className="eyebrow"><span /> Field record</p><h2>Test pumping</h2></div>{canWrite && boreholes.length > 0 && <details><summary>Record test</summary><TestPumpingForm boreholes={boreholes} /></details>}</div>{tests.length === 0 ? <p className="ws-muted">No test-pumping records. Derived values are calculated only from valid SWL, PWL and discharge measurements.</p> : <div className="water-table-wrap"><table className="report-table"><thead><tr><th>Date</th><th>Discharge</th><th>SWL</th><th>PWL</th><th>Drawdown</th><th>Specific capacity</th></tr></thead><tbody>{tests.map((test) => <tr key={test.id}><td>{test.testDate}</td><td>{test.pumpingRateM3H.toFixed(2)} m³/h</td><td>{test.staticWaterLevelM.toFixed(2)} m</td><td>{test.pumpingWaterLevelM.toFixed(2)} m</td><td>{test.drawdownM.toFixed(2)} m</td><td>{test.specificCapacityM3HPerM.toFixed(2)} m³/h/m</td></tr>)}</tbody></table></div>}</section>
      <section className="ws-card"><p className="eyebrow"><span /> Engineering planning</p><h2>Pump energy & storage</h2><PumpingPlanner /></section>
      <section className="ws-card water-monitoring-empty"><p className="eyebrow"><span /> Monitoring</p><h2>Insufficient data</h2><p>No telemetry is connected. Pump Health and Borehole Health will not be invented. Add validated manual or device readings in a later monitoring phase to establish baselines.</p></section>
    </>}
  </main>;
}
