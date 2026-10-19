import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext, getOverviewStats } from "@/features/workspace/queries";
import { listRecentScenarios, mostActionableScenario } from "@/features/workspace/scenario-queries";
import { nextStepFor, presentNextStep } from "@/features/workspace/next-step";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { ContinueHero } from "@/features/workspace/components/continue-hero";
import { optionLabel } from "@/features/workspace/option-label";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";
import { HomeEstimate } from "@/features/workspace/components/home-estimate";
import { listApprovedTariffs } from "@/features/decision-platform/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

const RECENT_OPTIONS = 5;

function HomeSkeleton() {
  return <SkeletonCards label="Loading your projects" />;
}

async function HomeContent({ organizationId }: { organizationId: string }) {
  const result = await safeQuery("home summary", () =>
    Promise.all([
      getOverviewStats(organizationId),
      mostActionableScenario(organizationId),
      listRecentScenarios(organizationId, RECENT_OPTIONS),
      loadSizingCatalog(organizationId, "KE"),
      listApprovedTariffs(organizationId),
    ]),
  );
  if (!result.ok) return <DegradedNotice />;
  const [stats, heroScenario, recentOptions, catalog, approvedTariffs] = result.data;
  // One row (and one next-step link) per project, newest option first, and
  // never the option the "Next step" card already shows.
  const seenProjects = new Set<string>(heroScenario ? [heroScenario.siteId] : []);
  const recent = recentOptions.filter((option) => {
    if (seenProjects.has(option.siteId)) return false;
    seenProjects.add(option.siteId);
    return true;
  });
  const fallback = heroScenario
    ? undefined
    : stats.siteCount === 0
      ? {
          href: "/workspace/projects?new=1",
          label: "Your first assessment",
          cta: "Start your first assessment",
          text: "Tell us your power needs, choose your system, then calculate. It takes a few minutes.",
        }
      : {
          href: "/workspace/plan",
          label: "Start an assessment",
          cta: "Start assessment",
          text: "Answer a few questions to save your first option.",
        };

  return (
    <>
      <ContinueHero scenario={heroScenario} fallback={fallback} />
      <HomeEstimate catalog={catalog} defaultTariffMajor={approvedTariffs.KE?.rateMajor ?? 0} />

      {recent.length > 0 && (
        <section className="saved-assessments" aria-label="Your projects">
          <div className="projects-section-heading">
            <h2>{heroScenario ? "Your other projects" : "Your projects"}</h2>
          </div>
          <ul className="assessment-list">
            {recent.map((option) => {
              const view = presentNextStep(nextStepFor(option));
              const action = view.primary ?? view.secondary;
              return (
                <li key={option.id}>
                  <div>
                    <h3><Link href={`/workspace/projects/${option.id}`}>{optionLabel(option.siteName, option.name)}</Link></h3>
                    <p>{view.status}</p>
                  </div>
                  {action && <Link className="text-link" href={action.href}>{action.label}</Link>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="ws-muted">
        {stats.siteCount > 0 && <><Link className="text-link" href="/workspace/projects">View all projects</Link> · </>}
        <Link className="text-link" href="/workspace/subscription">Your plan allowance</Link>
        {" · "}
        <Link className="text-link" href="/workspace/support">Get help</Link>
      </p>
    </>
  );
}

export default async function HomePage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  return (
    <main>
      <header className="ws-header">
        <h1>Good to see you, {context.displayName}.</h1>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organizationId={context.organization.id} />
      </Suspense>
    </main>
  );
}
