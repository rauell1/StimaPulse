import { Suspense } from "react";
import Link from "next/link";
import { getWorkspaceContext, getOverviewStats } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";

export const dynamic = "force-dynamic";

export const metadata = { title: "Overview | SafariCharge V2.1" };

function OverviewSkeleton() {
  return (
    <section className="ws-stats" aria-label="Loading workspace status">
      <article><strong style={{ opacity: 0.4 }}>-</strong><span>sites</span></article>
      <article><strong style={{ opacity: 0.4 }}>-</strong><span>scenarios</span></article>
      <article><strong style={{ opacity: 0.4 }}>-</strong><span>calculation runs</span></article>
    </section>
  );
}

async function OverviewContent({ organizationId }: { organizationId: string }) {
  const statsResult = await safeQuery("overview stats", () =>
    getOverviewStats(organizationId),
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
    <>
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

      <section className="ws-card" aria-label="Reports and Data Export">
        <h2>Reports &amp; Data Exports</h2>
        <p className="ws-muted">
          Access your saved scenario reports, client proposals, and raw JSON data records directly.
        </p>
        <div className="scenario-toolbar" style={{ marginTop: "14px" }}>
          <Link className="primary-button" href="/workspace/projects">
            View All Projects &amp; Reports →
          </Link>
          {stats.latestScenarioId && (
            <Link className="oauth-button" href={`/workspace/projects/${stats.latestScenarioId}`}>
              Latest Scenario Reports →
            </Link>
          )}
        </div>
      </section>

      <section className="ws-card ws-next" aria-label="Next best action">
        <h2>Next best action</h2>
        <p>{nextAction.text}</p>
        <Link className="primary-button" href={nextAction.href}>
          {nextAction.cta} →
        </Link>
      </section>
    </>
  );
}

export default async function OverviewPage() {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null; // layout renders onboarding/degraded

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Overview
        </p>
        <h1>Good to see you, {context.displayName}.</h1>
      </header>

      <Suspense fallback={<OverviewSkeleton />}>
        <OverviewContent organizationId={organization.id} />
      </Suspense>
    </main>
  );
}
