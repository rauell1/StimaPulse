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
import { ChooseDepth } from "@/features/workspace/components/choose-depth";
import { listApprovedTariffs } from "@/features/decision-platform/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { effectivePlan, PLANS } from "@/lib/billing/plans";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

const RECENT_OPTIONS = 5;

function HomeSkeleton() {
  return <SkeletonCards label="Loading your projects" />;
}

async function HomeContent({
  organization,
}: {
  organization: {
    id: string;
    planTier: string;
    planExpiresAt: Date | null;
    permanentEnterpriseAccess?: boolean;
  };
}) {
  const result = await safeQuery("home summary", () =>
    Promise.all([
      getOverviewStats(organization.id),
      mostActionableScenario(organization.id),
      listRecentScenarios(organization.id, RECENT_OPTIONS),
      loadSizingCatalog(organization.id, "KE"),
      listApprovedTariffs(organization.id),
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

  const planTier = effectivePlan(organization);
  const plan = PLANS[planTier];

  return (
    <>
      <ContinueHero scenario={heroScenario} />
      <ChooseDepth
        catalog={catalog}
        defaultTariffMajor={approvedTariffs.KE?.rateMajor ?? 0}
        plan={plan}
      />

      {(recent.length > 0 || !heroScenario) && (
        <section className="saved-assessments" aria-label="Your projects">
          <div className="projects-section-heading">
            <h2>{heroScenario ? "Your other projects" : "Your projects"}</h2>
          </div>
          {recent.length > 0 ? (
            <ul className="assessment-list">
              {recent.map((option) => {
                const view = presentNextStep(nextStepFor(option));
                const action = view.primary ?? view.secondary;
                return (
                  <li key={option.id}>
                    <div>
                      <h3>
                        <Link href={`/workspace/projects/${option.id}`}>
                          {optionLabel(option.siteName, option.name)}
                        </Link>
                      </h3>
                      <p>{view.status}</p>
                    </div>
                    {action && (
                      <Link className="text-link" href={action.href}>
                        {action.label}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="ws-card ws-empty">
              <h2>No saved projects yet</h2>
              <p className="ws-muted">
                Start a full assessment to save your first project, or try the Quick estimate above.
              </p>
              <Link className="primary-button" href="/workspace/plan">
                Start a full assessment
              </Link>
            </div>
          )}
        </section>
      )}

      <p className="ws-muted">
        {stats.siteCount > 0 && (
          <>
            <Link className="text-link" href="/workspace/projects">
              View all projects
            </Link>{" "}
            ·{" "}
          </>
        )}
        <Link className="text-link" href="/workspace/subscription">
          Your plan allowance
        </Link>
        {" · "}
        <Link className="text-link" href="/workspace/support">
          Get help
        </Link>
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
        <h1>Good to see you, {context.displayName}.</h1>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organization={context.organization} />
      </Suspense>
    </main>
  );
}
