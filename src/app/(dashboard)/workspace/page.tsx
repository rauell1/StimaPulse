import { db } from "@/db";
import { sql } from "drizzle-orm";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext, getOverviewStats, getPortfolioAggregates } from "@/features/workspace/queries";
import { mostActionableScenario } from "@/features/workspace/scenario-queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { ContinueHero } from "@/features/workspace/components/continue-hero";
import { OverviewMetrics } from "@/features/workspace/components/overview-metrics";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

function HomeSkeleton() {
  return <SkeletonCards label="Loading your projects" />;
}

async function HomeContent({ organizationId }: { organizationId: string }) {
  const result = await safeQuery("home summary", () =>
    Promise.all([
      getOverviewStats(organizationId),
      mostActionableScenario(organizationId),
      getPortfolioAggregates(organizationId),
      db().execute(sql`SELECT EXISTS (SELECT 1 FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id JOIN sites s ON s.id=c.site_id WHERE s.organization_id=${organizationId}::uuid AND s.deleted_at IS NULL AND c.deleted_at IS NULL AND r.status='succeeded' AND r.outputs IS NOT NULL) AS done`),
    ]),
  );
  if (!result.ok) return <DegradedNotice />;
  const [stats, heroScenario, aggregates, completed] = result.data;
  const fallback = heroScenario
    ? undefined
    : stats.siteCount === 0
      ? { href: "/workspace/projects?new=1", label: "Create your first project", cta: "Create project", text: "Start with the location and the outcome you want." }
      : { href: "/workspace/plan", label: "Start an assessment", cta: "Start assessment", text: "Answer a guided set of questions to create your first option." };

  return (
    <>
      {completed.rows[0]?.done !== true && <section className="subscription-card" aria-label="Getting started"><h2>Your first assessment</h2><p>Complete these steps to understand your site&apos;s energy options.</p><ol><li>{stats.siteCount > 0 ? "Project created" : <Link href="/workspace/projects?new=1">Create a project with its location</Link>}</li><li>{stats.scenarioCount > 0 ? "Assessment option saved" : <Link href="/workspace/plan">Enter demand, electricity price and equipment</Link>}</li><li><Link href={heroScenario ? `/workspace/projects/${heroScenario.id}` : "/workspace/projects"}>Calculate results and review the saved recommendation</Link></li></ol><p><Link href="/workspace/subscription">View your Free or Pro allowance</Link> · <Link href="/workspace/support">Get help</Link></p></section>}
      <ContinueHero scenario={heroScenario} fallback={fallback} />

      {stats.siteCount > 0 && (
        <details className="engineering-details" open><summary>See project totals and estimates</summary><OverviewMetrics aggregates={aggregates} /></details>
      )}

      <details className="simple-disclosure" open><summary>Project summary</summary>
      <section className="ws-stats" aria-label="Workspace summary">
        <article><strong>{stats.siteCount}</strong><span>{stats.siteCount === 1 ? "project" : "projects"}</span></article>
        <article><strong>{stats.scenarioCount}</strong><span>{stats.scenarioCount === 1 ? "option" : "options"}</span></article>
        <article><strong>{stats.runCount}</strong><span>{stats.runCount === 1 ? "calculation" : "calculations"}</span></article>
      </section>
      </details>

      <div className="ws-section-footer">
        <Link className="secondary-button" href="/workspace/projects">View all projects &rarr;</Link>
      </div>
    </>
  );
}

export default async function HomePage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> Your projects</p>
        <h1>Good to see you, {context.displayName}.</h1>
        <p className="ws-muted">Continue a project or start a new assessment.</p>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organizationId={context.organization.id} />
      </Suspense>
    </main>
  );
}
