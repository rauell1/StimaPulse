import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadKplcStatus } from "@/lib/tariffs/kplc-status-store";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Electricity prices we use" };
const dateLabel = (date: string | null) => date ? new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi",
}).format(new Date(date)) : "Not yet";
/** "Small Commercial 3 (SC3, 240 V)" becomes the name and the code and supply details. */
const splitClass = (label: string) => { const match = /^(.*?)\s*\((.*)\)$/.exec(label); return match ? { name: match[1], detail: match[2] } : { name: label, detail: "" }; };
const kes = (minor: number) => (minor / 100).toFixed(2);

export default async function ElectricityPricesPage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const [catalog, status] = await Promise.all([loadKplcCatalog(), loadKplcStatus().catch(() => null)]);
  const adjustmentsMonth = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${catalog.surchargesEffectiveFrom}T00:00:00Z`));
  return <main className="prices-page">
    <header className="ws-header">
      <h1>Electricity prices we use</h1>
      <p className="ws-muted">The Kenya Power base prices StimaPulse suggests when you start a full assessment. You always confirm the price from your own bill before calculating.</p>
    </header>
    <ul className="prices-status" aria-label="Price source">
      <li><span className="prices-dot" data-state={catalog.updatedAt ? "live" : "built-in"} aria-hidden="true" />{catalog.updatedAt ? `Published ${dateLabel(catalog.updatedAt)} from StimaTracker` : "Built-in prices until the first automatic update"}</li>
      <li>Bill adjustments from {adjustmentsMonth}</li>
      {status && <li>{status.lastSuccessfulAt ? `Last checked ${dateLabel(status.lastSuccessfulAt)}` : "Not checked for changes yet"}</li>}
    </ul>
    {catalog.source === "unavailable" && <p className="prices-alert" role="alert">Live prices are unavailable right now, so these are the built-in prices.</p>}
    <section className="prices-card" aria-labelledby="prices-title">
      <h2 id="prices-title">Current base prices</h2>
      <div className="ws-scroll-x"><table className="prices-table-new">
        <thead><tr><th scope="col">Customer class</th><th scope="col" className="prices-num">Regular<small>KES per kWh</small></th><th scope="col" className="prices-num">Off-peak<small>KES per kWh</small></th></tr></thead>
        <tbody>{catalog.profiles.map(profile => {
          const prices = profile.structure.energyWindows.map(window => window.pricePerKwhMinor);
          const { name, detail } = splitClass(profile.customerClass);
          return <tr key={profile.slug}>
            <th scope="row"><strong>{name}</strong>{detail && <small>{detail}</small>}</th>
            <td className="prices-num">{kes(Math.max(...prices))}</td>
            <td className="prices-num">{prices.length > 1 ? kes(Math.min(...prices)) : <span className="prices-flat">Same all day</span>}</td>
          </tr>;
        })}</tbody>
      </table></div>
    </section>
    <p className="prices-note">Saved assessments and reports keep the prices they were calculated with. To use a newer price, edit the assessment and calculate again. <a className="text-link" href="https://www.stimatracker.com/" target="_blank" rel="noopener noreferrer">View StimaTracker</a></p>
  </main>;
}
