import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";
import { JourneyMini } from "@/features/workspace/components/journey-mini";
import { listRecentScenarios } from "@/features/workspace/scenario-queries";
import { journeyPosition } from "@/features/workspace/journey";
import { optionLabel } from "@/features/workspace/option-label";
import { CookieSettingsLink } from "@/features/privacy-consent/components/CookieSettingsLink";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

function HomeSkeleton() {
  return <SkeletonCards label="Loading your workspace" />;
}

const RECENT_PROJECTS = 6;

/** Typical sites that open the Design studio already set up. */
const STARTERS = [
  { label: "Clinic or hospital", template: "hospital-50kw" },
  { label: "School", template: "school-20kw" },
  { label: "Factory", template: "tea-factory-100kw" },
  { label: "Petrol station", template: "petrol-station-15kw" },
] as const;

const NEW_PROJECT_STATES = { design: "current", details: "optional", results: "todo", proposal: "todo", quotes: "todo" } as const;

/**
 * Home has one job: start a project, or carry one on. Every project shows the
 * same five stages (Design, Details, Results, Proposal, Quotes) and the one
 * thing to do next, so the path is the same wherever you look.
 */
async function HomeContent({ organization }: { organization: { id: string; role: string } }) {
  const result = await safeQuery("home summary", () => listRecentScenarios(organization.id, RECENT_PROJECTS));
  if (!result.ok) return <DegradedNotice />;
  const canCreate = organization.role !== "viewer";
  // One row per project (site): its newest option.
  const seen = new Set<string>();
  const recent = result.data.filter((option) => (seen.has(option.siteId) ? false : (seen.add(option.siteId), true)));

  return (
    <>
      {canCreate && (
        <section className="home-start" aria-labelledby="home-start-title">
          <div>
            <h2 id="home-start-title">Start a new project</h2>
            <p className="ws-muted">Every project follows the same five steps. Begin by designing the site; you can stop at any step and carry on later.</p>
            <JourneyMini states={NEW_PROJECT_STATES} label="The five steps of a project" />
          </div>
          <div className="home-start-actions">
            <Link className="primary-button" href="/workspace/studio">Start a new design <span aria-hidden="true">→</span></Link>
            <p className="home-start-templates">
              <span>Or start from a typical site:</span>
              {STARTERS.map((item) => <Link key={item.template} href={`/workspace/studio?template=${item.template}`}>{item.label}</Link>)}
            </p>
          </div>
        </section>
      )}

      <section className="home-continue" aria-labelledby="home-continue-title">
        <div className="home-continue-heading">
          <h2 id="home-continue-title">Continue where you left off</h2>
          {recent.length > 0 && <Link className="text-link" href="/workspace/projects">All projects</Link>}
        </div>
        {recent.length > 0 ? (
          <ul className="home-projects">
            {recent.map((option) => {
              const position = journeyPosition(option);
              return (
                <li key={option.id}>
                  <div className="home-project-name">
                    <Link href={`/workspace/projects/${option.id}`}><strong>{optionLabel(option.siteName, option.name)}</strong></Link>
                    <span>{position.status}</span>
                  </div>
                  <JourneyMini states={position.states} />
                  {position.next && <Link className="secondary-button home-project-next" href={position.next.href}>{position.next.label}</Link>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="ws-muted">No projects yet. Your first design appears here once you save it.</p>
        )}
      </section>

      <p className="ws-muted home-footer-links">
        <span>Other ways to plan:</span>{" "}
        <Link className="text-link" href="/workspace/quick-sizing">Quick quote</Link>
        {" · "}
        <Link className="text-link" href="/workspace/plan">Full assessment form</Link>
        {" · "}
        <Link className="text-link" href="/workspace/subscription">Your plan allowance</Link>
        {" · "}
        <Link className="text-link" href="/workspace/support">Get help</Link>
        {" · "}
        <CookieSettingsLink />
      </p>
    </>
  );
}

export default async function HomePage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  return (
    <main>
      <header className={styles.greeting}>
        <p className="eyebrow"><span /> Planning workspace · {context.organization.name}</p>
        <h1>Good to see you, {context.displayName}.</h1>
        <p className="ws-muted">Design a system, check the results, share the proposal and compare supplier quotes, all in one place.</p>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organization={context.organization} />
      </Suspense>
    </main>
  );
}
