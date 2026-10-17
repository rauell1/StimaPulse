import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario, type ScenarioDetail } from "@/features/workspace/scenario-queries";
import { marketFor } from "@/features/workspace/plan-draft";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { formatMoneyMinor } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Compare scenarios" };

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
  // Comparing starts from the projects list ("Compare" on an option), so send
  // people there instead of a 404 when no pair has been chosen yet.
  if (!a || !b) redirect("/workspace/projects");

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
      label: "Engine",
      get: (s) =>
        s.latestRun ? `${s.latestRun.engineName} v${s.latestRun.engineVersion} (${s.latestRun.authority})` : "-",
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
        <h1>Side by side.</h1>
        <p className="ws-muted">
          Values come from each scenario&apos;s stored run - inputs, engine, and
          data versions are recorded with every number shown.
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
