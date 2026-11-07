import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario, listScenarios, type ScenarioDetail, type ScenarioListItem } from "@/features/workspace/scenario-queries";
import { marketFor } from "@/features/workspace/plan-draft";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { formatMoneyMinor } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Compare options" };

/**
 * Side-by-side comparison rendered from PERSISTED runs - never recomputed
 * on the fly, so what you compare is exactly what was saved.
 */

function value(
  scenario: ScenarioDetail,
  pick: (outputs: NonNullable<ScenarioDetail["latestRun"]>["outputs"]) => string,
): string {
  const outputs = scenario.latestRun?.outputs;
  return outputs ? pick(outputs) : "-";
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const { a, b } = await searchParams;
  // Without a chosen pair, ask for two options instead of redirecting away.
  if (!a || !b || a === b) {
    const options = await safeQuery("compare options", () => listScenarios(organization.id, null, 50));
    if (!options.ok) return <DegradedNotice />;
    return <ChooseOptions options={options.data.items} first={a ?? b} />;
  }

  const pair = await safeQuery("compare scenarios", () =>
    Promise.all([
      getScenario(organization.id, a),
      getScenario(organization.id, b),
    ]),
  );
  if (!pair.ok) return <DegradedNotice />;
  const [left, right] = pair.data;
  if (!left || !right) notFound();

  const scenarios = [left, right];
  const money = (s: ScenarioDetail, minor: number) => {
    const market = s.draft ? marketFor(s.draft.countryCode) : null;
    return market
      ? formatMoneyMinor(minor, market.currency, market.minorUnitExponent, market.countryCode)
      : String(minor);
  };

  const rows: { label: string; hint?: string; numeric?: boolean; get: (s: ScenarioDetail) => string }[] = [
    { label: "Site", get: (s) => s.siteName },
    { label: "Assumption version", hint: "the input set this result was produced from", get: (s) => String(s.assumptionVersion ?? "-") },
    {
      label: "Calculation",
      get: (s) =>
        s.latestRun ? (s.latestRun.authority === "authoritative" ? "Final calculation" : "Quick estimate") : "Not calculated yet",
    },
    { label: "Solar generation", hint: "kWh per day", numeric: true, get: (s) => value(s, (o) => o!.dispatch.solarKwhDay.toFixed(1)) },
    {
      label: "Total demand",
      hint: "kWh per day",
      numeric: true,
      get: (s) => value(s, (o) => (o!.dispatch.loadKwhDay + o!.dispatch.evKwhDay).toFixed(1)),
    },
    { label: "Grid import", hint: "kWh per day", numeric: true, get: (s) => value(s, (o) => o!.dispatch.gridImportKwhDay.toFixed(1)) },
    {
      label: "Renewable share",
      hint: "% of demand met on site",
      numeric: true,
      get: (s) =>
        value(s, (o) =>
          o!.dispatch.renewableFrac === null ? "-" : `${(o!.dispatch.renewableFrac * 100).toFixed(0)}%`,
        ),
    },
    {
      label: "Battery state of charge",
      hint: "minimum to maximum, %",
      numeric: true,
      get: (s) =>
        value(s, (o) => `${(o!.dispatch.minSocFrac * 100).toFixed(0)}-${(o!.dispatch.maxSocFrac * 100).toFixed(0)}%`),
    },
    {
      label: "Daily saving",
      hint: "against the no-investment baseline",
      numeric: true,
      get: (s) =>
        value(s, (o) =>
          o!.financial.baselineCostDayMinor > 0 ? money(s, o!.financial.savingsDayMinor) : "no tariff set",
        ),
    },
    {
      label: "Net present value (NPV)",
      numeric: true,
      get: (s) =>
        value(s, (o) => (o!.financial.baselineCostDayMinor > 0 ? money(s, o!.financial.npvMinor) : "-")),
    },
    {
      label: "Simple payback",
      hint: "years to recover the investment",
      numeric: true,
      get: (s) =>
        value(s, (o) =>
          o!.financial.simplePaybackYears === null ? "no payback" : `${o!.financial.simplePaybackYears.toFixed(1)} yr`,
        ),
    },
    { label: "Warnings raised", numeric: true, get: (s) => String(s.latestRun?.outputs?.warnings.length ?? "-") },
  ];

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Compare
        </p>
        <h1>Compare two options</h1>
        <p className="ws-muted">
          Values come from each option&apos;s saved final calculation, so
          what you compare is exactly what was calculated.
        </p>
      </header>

      <div className="compare-table-wrap">
        <table className="compare-table">
          <caption className="visually-hidden">
            {`Stored results for ${left.name} and ${right.name}, one metric per row.`}
          </caption>
          <thead>
            <tr>
              <th scope="col">Metric</th>
              {scenarios.map((s) => (
                <th key={s.id} scope="col" className="num">
                  <Link href={`/workspace/projects/${s.id}`}>{s.name}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">
                  {row.label}
                  {row.hint ? <small className="compare-row-hint">{row.hint}</small> : null}
                </th>
                {scenarios.map((s) => (
                  <td key={s.id} className={row.numeric ? "num" : undefined}>{row.get(s)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Link className="text-link" href="/workspace/projects">← All projects</Link>
    </main>
  );
}

function ChooseOptions({ options, first }: { options: ScenarioListItem[]; first?: string }) {
  const label = (o: ScenarioListItem) => (o.name === o.siteName ? o.name : `${o.siteName} · ${o.name}`);
  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Compare
        </p>
        <h1>Compare two options</h1>
        <p className="ws-muted">Choose two saved options to see their costs, savings and energy side by side.</p>
      </header>
      {options.length < 2 ? (
        <section className="ws-card">
          <h2>You need two options to compare</h2>
          <p className="ws-muted">Save another option for a project, then come back here.</p>
          <Link className="primary-button" href="/workspace/studio">Start a new design</Link>
        </section>
      ) : (
        <form className="ws-card compare-picker" action="/workspace/projects/compare" method="get">
          <label>
            First option
            <select name="a" defaultValue={first ?? options[0].id} required>
              {options.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}
            </select>
          </label>
          <label>
            Second option
            <select name="b" defaultValue={options.find((o) => o.id !== (first ?? options[0].id))?.id} required>
              {options.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}
            </select>
          </label>
          <button className="primary-button" type="submit">Compare</button>
        </form>
      )}
      <Link className="text-link" href="/workspace/projects">← All projects</Link>
    </main>
  );
}
