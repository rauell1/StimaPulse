import { Suspense } from "react";
import Link from "next/link";
import { getWorkspaceContext, getOverviewStats } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home | SafariCharge V2.1" };

function HomeSkeleton() {
  return <section className="ws-card"><p className="ws-muted">Loading your projects...</p></section>;
}

async function HomeContent({ organizationId }: { organizationId: string }) {
  const result = await safeQuery("home summary", () => getOverviewStats(organizationId));
  if (!result.ok) return <DegradedNotice />;
  const stats = result.data;
  const nextAction = stats.siteCount === 0
    ? { href: "/workspace/projects", label: "Create your first project", text: "Start with the location and the outcome you want." }
    : stats.latestScenarioId
      ? { href: `/workspace/projects/${stats.latestScenarioId}`, label: "Continue your latest project", text: "Review the recommendation and choose the next step." }
      : { href: "/workspace/plan", label: "Start an assessment", text: "Answer a guided set of questions to create your first option." };

  return (
    <>
      <section className="ws-card ws-next" aria-label="Recommended next action">
        <p className="eyebrow">Recommended next step</p>
        <h2>{nextAction.label}</h2>
        <p>{nextAction.text}</p>
        <Link className="primary-button" href={nextAction.href}>Continue</Link>
      </section>

      <section className="journey-grid" aria-label="How SafariCharge works">
        <article className="journey-card"><strong>1. Project</strong><p>Describe the site, systems and goals.</p></article>
        <article className="journey-card"><strong>2. Assessment</strong><p>Answer guided energy and budget questions.</p></article>
        <article className="journey-card"><strong>3. Recommendation</strong><p>Review cost, savings, resilience and tradeoffs.</p></article>
        <article className="journey-card"><strong>4. Proposal</strong><p>Share a clear, client-ready next step.</p></article>
      </section>

      <section className="ws-stats" aria-label="Workspace summary">
        <article><strong>{stats.siteCount}</strong><span>{stats.siteCount === 1 ? "project" : "projects"}</span></article>
        <article><strong>{stats.scenarioCount}</strong><span>{stats.scenarioCount === 1 ? "option" : "options"}</span></article>
        <article><strong>{stats.runCount}</strong><span>{stats.runCount === 1 ? "assessment" : "assessments"}</span></article>
      </section>

      <p><Link className="text-link" href="/workspace/projects">View all projects</Link></p>
    </>
  );
}

export default async function HomePage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) return null;
  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow"><span /> Home</p>
        <h1>Good to see you, {context.displayName}.</h1>
        <p className="ws-muted">Pick up where you left off or start a new client project.</p>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organizationId={context.organization.id} />
      </Suspense>
    </main>
  );
}
