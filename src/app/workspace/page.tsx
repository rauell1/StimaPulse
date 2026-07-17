import Link from "next/link";
import { getWorkspaceContext, getOverviewStats } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";

export const dynamic = "force-dynamic";

export const metadata = { title: "Overview | SafariCharge V2" };

/**
 * Overview: what is being assessed, what exists, and the next best action.
 * Every number here comes from the database; there are no illustrative
 * KPIs on authenticated pages.
 */
export default async function OverviewPage() {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null; // layout renders onboarding/degraded

  const statsResult = await safeQuery("overview stats", () =>
    getOverviewStats(organization.id),
  );
  if (!statsResult.ok) return <DegradedNotice />;
  const stats = statsResult.data;
  const nextAction =
    stats.siteCount === 0
      ? {
          text: "Describe your first site to unlock planning.",
          href: "/workspace/projects",
          cta: "Add a site",
        }
      : stats.latestScenarioId
        ? {
            text: "See how your latest saved system performs across the day.",
            href: `/workspace/simulate?scenario=${stats.latestScenarioId}`,
            cta: "Open Simulate",
          }
        : {
            text: "Walk the guided plan for a site.",
            href: "/workspace/plan",
            cta: "Open Plan",
          };

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Overview
        </p>
        <h1>Good to see you, {context.displayName}.</h1>
      </header>

      <section className="ws-stats" aria-label="Workspace status">
        <article>
          <strong>{stats.siteCount}</strong>
          <span>{stats.siteCount === 1 ? "site" : "sites"}</span>
        </article>
        <article>
          <strong>{stats.scenarioCount}</strong>
          <span>{stats.scenarioCount === 1 ? "scenario" : "scenarios"}</span>
        </article>
        <article>
          <strong>{stats.runCount}</strong>
          <span>{stats.runCount === 1 ? "calculation run" : "calculation runs"}</span>
        </article>
      </section>

      <section className="ws-card" aria-label="Latest calculation">
        <h2>Latest calculation</h2>
        {stats.runCount === 0 ? (
          <p className="ws-muted">
            No calculations yet. When they arrive, previews and authoritative
            server runs will be clearly distinguished here, each recording its
            inputs, engine version, and data versions.
          </p>
        ) : stats.latestScenarioId ? (
          <p className="ws-muted">
            Your latest saved calculation is ready to explore in the simulator.
          </p>
        ) : (
          <p className="ws-muted">Open Projects to review calculation history.</p>
        )}
      </section>

      <section className="ws-card ws-next" aria-label="Next best action">
        <h2>Next best action</h2>
        <p>{nextAction.text}</p>
        <Link className="primary-button" href={nextAction.href}>
          {nextAction.cta} →
        </Link>
      </section>
    </main>
  );
}
