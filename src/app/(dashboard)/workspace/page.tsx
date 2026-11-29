import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";
import { JourneyMini } from "@/features/workspace/components/journey-mini";
import { listRecentScenarios, type ScenarioListItem } from "@/features/workspace/scenario-queries";
import { journeyPosition } from "@/features/workspace/journey";
import { optionLabel } from "@/features/workspace/option-label";
import { CookieSettingsLink } from "@/features/privacy-consent/components/CookieSettingsLink";
import { Badge, KpiGrid, KpiTile } from "@/components/ui";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

function HomeSkeleton() {
  return <SkeletonCards label="Loading your workspace" />;
}

const RECENT_PROJECTS = 6;

function resolveSystemKind(option: ScenarioListItem) {
  if (option.waterPumpingEnabled) {
    return { label: "Solar Pumping", kind: "pumping" as const };
  }
  if (!option.gridEnabled) {
    return { label: "Standalone Microgrid", kind: "offgrid" as const };
  }
  return { label: "Grid-Connected", kind: "grid" as const };
}

const MODES = [
  {
    mode: "grid",
    href: "/workspace/studio?new=1&architecture=grid-tied",
    title: "Solar on grid power",
    text: "Cut KPLC bills at sites that use most power in the day.",
    icon: <path d="M12 2v20M5 7h14M3 14h18M7 21l5-19 5 19" />,
  },
  {
    mode: "hybrid",
    href: "/workspace/studio?new=1&architecture=hybrid",
    title: "Solar with battery backup",
    text: "Keep power on through outages, or run fully off grid.",
    icon: <><rect x="2" y="7" width="16" height="12" rx="2" /><path d="M6 11v4M12 11v4M18 10h2a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2" /></>,
  },
  {
    mode: "pumping",
    href: "/workspace/studio?new=1&mode=water-pumping&template=water-pumping-15kw",
    title: "Solar water pumping",
    text: "Size the pump and panels for a borehole or farm.",
    icon: <path d="M12 2v6M8 8h8M6 14h12v7a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-7zM12 14v4" />,
  },
] as const;

const SHORTCUTS = [
  { href: "/workspace/projects/compare", label: "Compare options" },
  { href: "/workspace/decisions", label: "Costs and finance" },
  { href: "/workspace/equipment", label: "Equipment catalog" },
  { href: "/workspace/electricity-prices", label: "KPLC tariffs" },
  { href: "/workspace/microinverters", label: "Microinverter sizing" },
  { href: "/workspace/organization", label: "Proposal branding" },
] as const;

/**
 * Workspace home: start a design, pick up a recent project, or jump to a tool.
 * One primary choice per section keeps the screen easy to scan.
 */
async function HomeContent({
  organization,
}: {
  organization: { id: string; role: string; name: string; planTier: string };
}) {
  const result = await safeQuery("home summary", () => listRecentScenarios(organization.id, RECENT_PROJECTS));
  if (!result.ok) return <DegradedNotice />;
  const canCreate = organization.role !== "viewer";

  // One row per site: its newest option.
  const seen = new Set<string>();
  const recent = result.data.filter((option) => (seen.has(option.siteId) ? false : (seen.add(option.siteId), true)));
  const simulatedCount = recent.filter((option) => journeyPosition(option).states.results === "done").length;

  return (
    <>
      <section className={styles.pulseSection} aria-label="Workspace overview">
        <KpiGrid>
          <KpiTile
            tone="brand"
            label="Active sites"
            value={recent.length}
            detail={`Recent sites in ${organization.name}`}
          />
          <KpiTile
            tone="default"
            label="Saved options"
            value={result.data.length}
            detail="Recent design scenarios"
          />
          <KpiTile
            tone="dark"
            label="Proposal ready"
            value={simulatedCount}
            detail="Simulated with full-year results"
          />
          <KpiTile
            tone="solar"
            label="Workspace access"
            value="Open & Free"
            detail="Unlimited PDF, Word & AI engineering"
          />
        </KpiGrid>
      </section>

      {canCreate && (
        <section className={styles.section} aria-labelledby="home-start-title">
          <h2 id="home-start-title" className={styles.sectionTitle}>Start a new design</h2>
          <div className={styles.modes}>
            {MODES.map((item) => (
              <Link key={item.mode} href={item.href} className={styles.mode} data-mode={item.mode}>
                <span className={styles.modeIcon} aria-hidden="true">
                  <svg viewBox="0 0 24 24" aria-hidden="true">{item.icon}</svg>
                </span>
                <span className={styles.modeTitle}>{item.title}</span>
                <span className={styles.modeText}>{item.text}</span>
                <span className={styles.modeCta}>Start <span aria-hidden="true">→</span></span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className={`home-continue ${styles.section}`} aria-labelledby="home-continue-title">
        <div className="home-continue-heading">
          <h2 id="home-continue-title" className={styles.sectionTitle}>Recent projects</h2>
          {recent.length > 0 && <Link className="text-link" href="/workspace/projects">All projects</Link>}
        </div>

        {recent.length > 0 ? (
          <ul className="home-projects">
            {recent.map((option) => {
              const position = journeyPosition(option);
              const kind = resolveSystemKind(option);
              return (
                <li key={option.id}>
                  <div className="home-project-name">
                    <span className="home-project-kind-badge" data-kind={kind.kind}>
                      {kind.label}
                    </span>
                    <Link href={`/workspace/projects/${option.id}`}>
                      <strong>{optionLabel(option.siteName, option.name)}</strong>
                    </Link>
                    <span>{position.status}</span>
                  </div>
                  <JourneyMini states={position.states} />
                  {position.next && (
                    <Link className="secondary-button home-project-next" href={position.next.href}>
                      {position.next.label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>No projects yet</p>
            <p className="ws-muted">Start a design above, or open a ready-made example to see how it works:</p>
            <p className={styles.templates}>
              <Link href="/workspace/studio?template=hospital-50kw">50 kW clinic with backup</Link>
              <Link href="/workspace/studio?template=tea-factory-100kw">100 kW tea factory</Link>
              <Link href="/workspace/studio?template=school-20kw">20 kW school</Link>
            </p>
          </div>
        )}
      </section>

      <nav className={styles.section} aria-labelledby="home-tools-title">
        <h2 id="home-tools-title" className={styles.sectionTitle}>Tools</h2>
        <ul className={styles.shortcuts}>
          {SHORTCUTS.map((item) => (
            <li key={item.href}><Link href={item.href}>{item.label}</Link></li>
          ))}
        </ul>
      </nav>

      <p className="ws-muted home-footer-links">
        <Link className="text-link" href="/workspace/subscription">Workspace usage</Link>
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
        <div className={styles.greetingMeta}>
          <Badge variant="brand">{context.organization.name}</Badge>
        </div>
        <h1>Good to see you, {context.displayName}.</h1>
        <p className="ws-muted">What would you like to work on today?</p>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organization={context.organization} />
      </Suspense>
    </main>
  );
}
