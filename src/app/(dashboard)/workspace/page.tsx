import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext, getOverviewStats } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";
import { ProjectCreateDialog } from "@/features/workspace/components/project-create-dialog";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { listCustomers } from "@/features/customers/queries";
import { customersReady } from "@/features/customers/availability";
import { mostActionableScenario } from "@/features/workspace/scenario-queries";
import { nextStepFor, presentNextStep } from "@/features/workspace/next-step";
import { optionLabel } from "@/features/workspace/option-label";
import { CookieSettingsLink } from "@/features/privacy-consent/components/CookieSettingsLink";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

function HomeSkeleton() {
  return <SkeletonCards label="Loading your workspace" />;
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
      listCustomers(organization.id),
      customersReady(),
      mostActionableScenario(organization.id),
    ]),
  );
  if (!result.ok) return <DegradedNotice />;
  const [stats, customerList, customersEnabled, heroScenario] = result.data;
  const canCreate = organization.role !== "viewer";
  const customerOptions = customerList.map(({ id, name }) => ({ id, name }));

  const resumeView = heroScenario ? presentNextStep(nextStepFor(heroScenario)) : null;
  const resumeHref = resumeView?.primary?.href ?? (heroScenario ? `/workspace/projects/${heroScenario.id}` : "/workspace/projects");
  const resumeActionLabel = resumeView?.primary?.label ?? "Resume project";

  return (
    <>
      {/* Overview Pulse Metrics Bar */}
      <div className="home-stats-bar" aria-label="Workspace overview metrics">
        <div className="home-stat-chip">
          <span>Active sites:</span>
          <strong>{stats.siteCount}</strong>
        </div>
        <div className="home-stat-chip">
          <span>Project options:</span>
          <strong>{stats.scenarioCount}</strong>
        </div>
        <div className="home-stat-chip">
          <span>Calculations run:</span>
          <strong>{stats.runCount}</strong>
        </div>
        {customersEnabled && (
          <div className="home-stat-chip">
            <span>Clients:</span>
            <strong>{customerList.length}</strong>
          </div>
        )}
        <div className="home-stat-chip market-pulse" title="EPRA gazetted commercial Time-of-Use rates">
          <span className="market-pulse-dot" aria-hidden="true" />
          <span>EPRA / KPLC:</span>
          <strong>KES 12.50 / 19.80 TOU</strong>
        </div>
      </div>

      {/* 1-Line Quick Resume Bar for Returning Planners */}
      {heroScenario && (
        <div className="home-resume-bar" aria-label="Resume recent project">
          <span className="home-resume-badge">Resume recent</span>
          <Link href={resumeHref} className="home-resume-link">
            <strong>{optionLabel(heroScenario.siteName, heroScenario.name)}</strong>
            <span className="home-resume-action">{resumeActionLabel} →</span>
          </Link>
        </div>
      )}

      {/* Sample Commercial Project Banner for First-Time Users */}
      {stats.siteCount === 0 && (
        <div className="home-sample-banner" aria-label="Explore sample commercial project">
          <div className="home-sample-content">
            <span className="home-sample-badge">First time in StimaPulse?</span>
            <h3>Explore a pre-sized commercial solar project</h3>
            <p>Inspect a 50 kW Hospital hybrid system with satellite rooftop layout, 24h demand curve, single-line diagram, and client proposal.</p>
          </div>
          <Link href="/workspace/studio?template=hospital-50kw" className="primary-button home-sample-action">
            Explore sample in Studio →
          </Link>
        </div>
      )}

      {/* 3-Card Planning Pathways Launchpad */}
      {canCreate && (
        <section className="home-launchpad" aria-label="Planning pathways">
          <div className="home-launch-card featured">
            <div className="home-launch-top">
              <span className="home-launch-pill">Interactive Map</span>
            </div>
            <Link href="/workspace/studio" className="home-launch-main-link">
              <h3 className="home-launch-title">Visual Design Studio</h3>
              <p className="home-launch-desc">
                Draw roof polygons on satellite imagery, size solar and batteries, and get instant equipment quick quotes.
              </p>
            </Link>
            <div className="home-launch-presets">
              <span className="home-launch-preset-label">1-click starter presets:</span>
              <div className="home-launch-preset-tags">
                <Link href="/workspace/studio?template=hospital-50kw" className="home-preset-tag">50kW Hospital</Link>
                <Link href="/workspace/studio?template=tea-factory-100kw" className="home-preset-tag">100kW Tea Factory</Link>
                <Link href="/workspace/studio?template=school-20kw" className="home-preset-tag">20kW School</Link>
                <Link href="/workspace/studio?template=petrol-station-15kw" className="home-preset-tag">15kW Petrol Mart</Link>
              </div>
            </div>
            <Link href="/workspace/studio" className="home-launch-action">Open Visual Studio →</Link>
          </div>

          <Link href="/workspace/quick-sizing" className="home-launch-card">
            <div className="home-launch-top">
              <span className="home-launch-pill">1-Minute Ballpark</span>
            </div>
            <h3 className="home-launch-title">Quick Sizing</h3>
            <p className="home-launch-desc">
              Fast equipment, CapEx, and simple payback numbers on a single screen without drawing boundaries.
            </p>
            <span className="home-launch-action">Calculate quick quote →</span>
          </Link>

          <Link href="/workspace/plan" className="home-launch-card">
            <div className="home-launch-top">
              <span className="home-launch-pill">Authoritative 8,760h</span>
            </div>
            <h3 className="home-launch-title">Full Assessment</h3>
            <p className="home-launch-desc">
              Simulate a full year against gazetted KPLC time-of-use tariffs, generator curves, and export bankable proposals.
            </p>
            <span className="home-launch-action">Start full assessment →</span>
          </Link>
        </section>
      )}

      {/* Action dialogs for creating manual site or customer */}
      {canCreate && (
        <div className="home-actions" aria-label="Start something new">
          <ProjectCreateDialog defaultOpen={false} buttonClassName="secondary-button" buttonLabel="New project site">
            <NewSiteForm customers={customerOptions} customersEnabled={customersEnabled} />
          </ProjectCreateDialog>
          {customersEnabled && (
            <ProjectCreateDialog
              defaultOpen={false}
              buttonLabel="New customer"
              buttonClassName="secondary-button"
              title="Add a customer"
              description="Only the name is needed. Add contact details now or later."
            >
              <CustomerForm />
            </ProjectCreateDialog>
          )}
        </div>
      )}

      <p className="ws-muted home-footer-links">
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
        <p className="ws-muted">Design commercial solar systems, compare equipment quotes, and generate bankable client proposals.</p>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organization={context.organization} />
      </Suspense>
    </main>
  );
}
