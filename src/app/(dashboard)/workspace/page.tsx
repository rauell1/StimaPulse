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
import { HashDetails } from "@/features/workspace/components/hash-details";
import { ProjectCreateDialog } from "@/features/workspace/components/project-create-dialog";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { listCustomers, recentCustomers } from "@/features/customers/queries";
import { projectCountLabel } from "@/features/customers/format";
import { customersReady } from "@/features/customers/availability";
import { StartToFinish } from "@/features/workspace/components/start-to-finish";
import { journeySteps, nextJourneyStep } from "@/features/workspace/start-to-finish";
import { listApprovedTariffs } from "@/features/decision-platform/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { effectivePlan, PLANS } from "@/lib/billing/plans";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

const RECENT_OPTIONS = 5;
const RECENT_CUSTOMERS = 5;

function HomeSkeleton() {
  return <SkeletonCards label="Loading your projects" />;
}

async function HomeContent({
  organization,
}: {
  organization: {
    id: string;
    role: string;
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
      listCustomers(organization.id),
      customersReady(),
    ]),
  );
  if (!result.ok) return <DegradedNotice />;
  const [stats, heroScenario, recentOptions, catalog, approvedTariffs, customerList, customersEnabled] = result.data;
  const canCreate = organization.role !== "viewer";
  const customerOptions = customerList.map(({ id, name }) => ({ id, name }));
  const steps = journeySteps({
    customersEnabled,
    customerCount: customerList.length,
    projectCount: stats.siteCount,
    optionCount: stats.scenarioCount,
    calculatedCount: stats.runCount,
    continueHref: heroScenario ? presentNextStep(nextStepFor(heroScenario)).primary?.href : undefined,
  });
  const guiding = canCreate && nextJourneyStep(steps) !== null;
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
      {guiding && <StartToFinish steps={steps} />}

      {canCreate && !guiding && (
        <div className="home-actions" aria-label="Start something new">
          <Link className="primary-button" href="/workspace/studio">Start a new design</Link>
          <ProjectCreateDialog defaultOpen={false} buttonClassName="secondary-button">
            <NewSiteForm customers={customerOptions} customersEnabled={customersEnabled} />
          </ProjectCreateDialog>
          {customersEnabled && <ProjectCreateDialog
            defaultOpen={false}
            buttonLabel="New customer"
            buttonClassName="secondary-button"
            title="Add a customer"
            description="Only the name is needed. Add contact details now or later."
          >
            <CustomerForm />
          </ProjectCreateDialog>}
        </div>
      )}

      {!guiding && <ContinueHero scenario={heroScenario} />}

      <div className={customersEnabled ? "home-columns" : "home-columns home-columns-single"}>
        {customersEnabled && <section className="home-panel" aria-labelledby="home-customers-title">
          <div className="home-panel-heading">
            <h2 id="home-customers-title">Customers</h2>
            {customerList.length > 0 && <Link className="text-link" href="/workspace/customers">See all</Link>}
          </div>
          {customerList.length > 0 ? (
            <ul className="home-list">
              {recentCustomers(customerList, RECENT_CUSTOMERS).map((customer) => (
                <li key={customer.id}>
                  <Link href={`/workspace/customers/${customer.id}`}>
                    <strong>{customer.name}</strong>
                    <span>{projectCountLabel(customer.projectCount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ws-muted">
              Add the people you plan for, then keep each one&apos;s projects together.
              {canCreate && <> <Link className="text-link" href="/workspace/customers?new=1">Add your first customer</Link></>}
            </p>
          )}
        </section>}

        <section className="home-panel" aria-labelledby="home-projects-title">
          <div className="home-panel-heading">
            <h2 id="home-projects-title">{heroScenario ? "Other projects" : "Projects"}</h2>
            {stats.siteCount > 0 && <Link className="text-link" href="/workspace/projects">See all</Link>}
          </div>
          {recent.length > 0 ? (
            <ul className="home-list">
              {recent.map((option) => {
                const view = presentNextStep(nextStepFor(option));
                const action = view.primary ?? view.secondary;
                return (
                  <li key={option.id}>
                    <Link href={action?.href ?? `/workspace/projects/${option.id}`}>
                      <strong>{optionLabel(option.siteName, option.name)}</strong>
                      <span>{action?.label ?? view.status}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="ws-muted">
              {heroScenario ? "Nothing else in progress." : "No saved projects yet. Start one with Start a new design."}
            </p>
          )}
        </section>
      </div>

      <HashDetails
        id="quick-number"
        className="home-quick-estimate"
        summary={<><strong>Need a quick number?</strong> <span>Price and payback in under a minute, nothing saved.</span></>}
      >
        <ChooseDepth
          catalog={catalog}
          defaultTariffMajor={approvedTariffs.KE?.rateMajor ?? 0}
          plan={plan}
        />
      </HashDetails>

      <p className="ws-muted home-footer-links">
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
      <header className={styles.greeting}>
        <h1>Good to see you, {context.displayName}.</h1>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organization={context.organization} />
      </Suspense>
    </main>
  );
}
