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
    ]),
  );
  if (!result.ok) return <DegradedNotice />;
  const [stats, customerList, customersEnabled] = result.data;
  const canCreate = organization.role !== "viewer";
  const customerOptions = customerList.map(({ id, name }) => ({ id, name }));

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
      </div>

      {/* 3-Card Planning Pathways Launchpad */}
      {canCreate && (
        <section className="home-launchpad" aria-label="Planning pathways">
          <Link href="/workspace/studio" className="home-launch-card featured">
            <div className="home-launch-top">
              <span className="home-launch-pill">Interactive Map</span>
            </div>
            <h3 className="home-launch-title">Visual Design Studio</h3>
            <p className="home-launch-desc">
              Draw roof polygons on satellite imagery, size solar and batteries, and get instant equipment quick quotes.
            </p>
            <span className="home-launch-action">Open Visual Studio →</span>
          </Link>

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
