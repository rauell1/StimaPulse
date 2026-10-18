import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadKplcStatus } from "@/lib/tariffs/kplc-status-store";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Electricity prices we use" };
const dateLabel = (date: string | null) => date ? new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi",
}).format(new Date(date)) : "Not yet";

export default async function ElectricityPricesPage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const [catalog, status] = await Promise.all([loadKplcCatalog(), loadKplcStatus().catch(() => null)]);
  const adjustmentsMonth = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${catalog.surchargesEffectiveFrom}T00:00:00Z`));
  return <main>
    <header className="ws-header">
      <p className="eyebrow"><span /> Quotes and costs · Prices and sources</p>
      <h1>Electricity prices we use</h1>
      <p className="ws-muted">These are the Kenya Power base prices StimaPulse suggests when you start a new assessment. You always confirm the price from your own bill before calculating.</p>
    </header>
    <section className="ws-card">
      <h2>Current base prices</h2>
      <p>{catalog.updatedAt ? `Published ${dateLabel(catalog.updatedAt)} from StimaTracker.` : "Showing dated built-in prices until the first automatic update."} Monthly bill adjustments are from {adjustmentsMonth}.</p>
      {catalog.source === "unavailable" && <p role="alert">Live prices are unavailable right now, so these are the built-in prices.</p>}
      {status && <p className="ws-muted">Last checked for changes: {dateLabel(status.lastSuccessfulAt ?? null)}.</p>}
      <div style={{ overflowX: "auto" }}><table className="report-table prices-table">
        <thead><tr><th scope="col">Customer class</th><th scope="col">Regular KES/kWh</th><th scope="col">Off-peak KES/kWh</th></tr></thead>
        <tbody>{catalog.profiles.map(profile => <tr key={profile.slug}>
          <th scope="row">{profile.customerClass}</th>
          <td>{(Math.max(...profile.structure.energyWindows.map(window => window.pricePerKwhMinor)) / 100).toFixed(2)}</td>
          <td>{profile.structure.energyWindows.length > 1 ? (Math.min(...profile.structure.energyWindows.map(window => window.pricePerKwhMinor)) / 100).toFixed(2) : "Not applicable"}</td>
        </tr>)}</tbody>
      </table></div>
      <p>Saved assessments and reports keep the prices they were calculated with. To use a newer price, edit the assessment and calculate again.</p>
      <p><a className="text-link" href="https://www.stimatracker.com/" target="_blank" rel="noopener noreferrer">View StimaTracker</a></p>
    </section>
  </main>;
}
