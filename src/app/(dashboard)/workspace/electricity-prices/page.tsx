import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadKplcStatus } from "@/lib/tariffs/kplc-status-store";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Electricity price updates | StimaPulse" };
const dateLabel = (date: string | null) => date ? new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi",
}).format(new Date(date)) : "Not yet";

export default async function ElectricityPricesPage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const [catalog, status] = await Promise.all([loadKplcCatalog(), loadKplcStatus().catch(() => null)]);
  return <main>
    <header className="ws-header">
      <p className="eyebrow"><span /> Electricity prices</p>
      <h1>Are the price updates working?</h1>
      <p className="ws-muted">StimaTracker is our trusted price source. Scheduled checks run through cron-job.org twice each month.</p>
    </header>
    <section className="ws-card">
      <h2>{status?.healthy ? "The last check succeeded." : "The price check needs attention."}</h2>
      <p role="status">{status?.message ?? "We could not check the job right now. Try refreshing."}</p>
      <dl>
        <dt>Last attempt</dt><dd>{dateLabel(status?.lastAttemptAt ?? null)}</dd>
        <dt>Last successful check</dt><dd>{dateLabel(status?.lastSuccessfulAt ?? null)}</dd>
        <dt>Last price publication</dt><dd>{dateLabel(status?.lastPricesChangedAt ?? null)}</dd>
        <dt>Monthly bill adjustments</dt><dd>{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${catalog.surchargesEffectiveFrom}T00:00:00Z`))}</dd>
      </dl>
      <p>Base price checks do not make older monthly adjustments current. Existing assessments and reports keep their saved prices; apply a current tariff to use it in a new calculation.</p>
      <p><a className="primary-button" href="/workspace/electricity-prices">Refresh status</a></p>
      <details>
        <summary>Quick cron-job.org test</summary>
        <p>Choose Test run in cron-job.org, then refresh this page. The last successful check should advance. The job response must be JSON with job “kplc-tariff-sync” and status “ok”, not a website page.</p>
        <p>A successful test proves the endpoint worked. Confirm the job is enabled with the correct schedule in cron-job.org.</p>
        <p><a href="/api/cron/scan-kplc-tariffs/status" target="_blank" rel="noopener noreferrer">Open read-only job status</a></p>
        {status?.lastError && <p>Check result: {status.lastError}. Current published prices are preserved.</p>}
      </details>
    </section>
    <section className="ws-card">
      <h2>Current base prices</h2>
      <p>{catalog.updatedAt ? `Published ${dateLabel(catalog.updatedAt)} from StimaTracker.` : "Showing dated bundled prices until the first successful automatic update."}</p>
      {catalog.source === "unavailable" && <p role="alert">Live price storage is unavailable. These are bundled fallback prices.</p>}
      <div style={{ overflowX: "auto" }}><table>
        <thead><tr><th scope="col">Customer class</th><th scope="col">Regular KES/kWh</th><th scope="col">Off-peak KES/kWh</th></tr></thead>
        <tbody>{catalog.profiles.map(profile => <tr key={profile.slug}>
          <th scope="row">{profile.customerClass}</th>
          <td>{(Math.max(...profile.structure.energyWindows.map(window => window.pricePerKwhMinor)) / 100).toFixed(2)}</td>
          <td>{profile.structure.energyWindows.length > 1 ? (Math.min(...profile.structure.energyWindows.map(window => window.pricePerKwhMinor)) / 100).toFixed(2) : "Not applicable"}</td>
        </tr>)}</tbody>
      </table></div>
      <p><a href="https://www.stimatracker.com/" target="_blank" rel="noopener noreferrer">View StimaTracker</a></p>
    </section>
  </main>;
}
