import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario, type ScenarioDetail } from "@/features/workspace/scenario-queries";
import { marketFor } from "@/features/workspace/plan-draft";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { formatMoneyMinor } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Compare scenarios | SafariCharge V2.1" };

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
  if (!a || !b) notFound();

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

  const rows: { label: string; get: (s: ScenarioDetail) => string }[] = [
    { label: "Site", get: (s) => s.siteName },
    { label: "Assumption version", get: (s) => String(s.assumptionVersion ?? "-") },
    {
      label: "Engine",
      get: (s) =>
        s.latestRun ? `${s.latestRun.engineName} v${s.latestRun.engineVersion} (${s.latestRun.authority})` : "-",
    },
    { label: "Solar kWh/day", get: (s) => value(s, (o) => o!.dispatch.solarKwhDay.toFixed(1)) },
    {
      label: "Demand kWh/day",
      get: (s) => value(s, (o) => (o!.dispatch.loadKwhDay + o!.dispatch.evKwhDay).toFixed(1)),
    },
    { label: "Grid import kWh/day", get: (s) => value(s, (o) => o!.dispatch.gridImportKwhDay.toFixed(1)) },
    {
      label: "Renewable share",
      get: (s) =>
        value(s, (o) =>
          o!.dispatch.renewableFrac === null ? "-" : `${(o!.dispatch.renewableFrac * 100).toFixed(0)}%`,
        ),
    },
    {
      label: "Battery SOC range",
      get: (s) =>
        value(s, (o) => `${(o!.dispatch.minSocFrac * 100).toFixed(0)}-${(o!.dispatch.maxSocFrac * 100).toFixed(0)}%`),
    },
    {
      label: "Daily saving",
      get: (s) =>
        value(s, (o) =>
          o!.financial.baselineCostDayMinor > 0 ? money(s, o!.financial.savingsDayMinor) : "no tariff set",
        ),
    },
    {
      label: "NPV",
      get: (s) =>
        value(s, (o) => (o!.financial.baselineCostDayMinor > 0 ? money(s, o!.financial.npvMinor) : "-")),
    },
    {
      label: "Payback",
      get: (s) =>
        value(s, (o) =>
          o!.financial.simplePaybackYears === null ? "no payback" : `${o!.financial.simplePaybackYears.toFixed(1)} yr`,
        ),
    },
    { label: "Warnings", get: (s) => String(s.latestRun?.outputs?.warnings.length ?? "-") },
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
          <thead>
            <tr>
              <th scope="col" aria-label="Metric" />
              {scenarios.map((s) => (
                <th key={s.id} scope="col">
                  <Link href={`/workspace/projects/${s.id}`}>{s.name}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {scenarios.map((s) => (
                  <td key={s.id}>{row.get(s)}</td>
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
