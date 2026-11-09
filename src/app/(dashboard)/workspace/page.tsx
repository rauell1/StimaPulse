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
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

function HomeSkeleton() {
  return <SkeletonCards label="Loading your workspace" />;
}

const RECENT_PROJECTS = 6;

/** Benchmark Kenya facilities that open the sizing sheet pre-calibrated. */
const BENCHMARK_TEMPLATES = [
  { label: "Clinic or hospital (50 kW)", template: "hospital-50kw" },
  { label: "Secondary school (20 kW)", template: "school-20kw" },
  { label: "Tea factory (100 kW)", template: "tea-factory-100kw" },
  { label: "Petrol station (15 kW)", template: "petrol-station-15kw" },
] as const;

function resolveSystemKind(option: ScenarioListItem) {
  if (option.waterPumpingEnabled) {
    return { label: "Solar Pumping", icon: "🚰", kind: "pumping" as const };
  }
  if (!option.gridEnabled) {
    return { label: "Standalone Microgrid", icon: "🔋", kind: "offgrid" as const };
  }
  return { label: "Grid-Connected", icon: "井", kind: "grid" as const };
}

/**
 * PVsyst 8.0 & HOMER Pro-calibrated workspace homepage:
 * 1. 3-Mode Primary Launchpad (Grid-Connected, Standalone/Hybrid, Solar Pumping)
 * 2. Recent Projects with system kind badges and 5-stage progress
 * 3. Engineering Utilities & Databases dock (Equipment, EPRA tariffs, Climatology, Engines)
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

  return (
    <>
      {canCreate && (
        <section className="pvsyst-launchpad-section" aria-labelledby="pvsyst-modes-title">
          <div className="pvsyst-launchpad-heading">
            <h2 id="pvsyst-modes-title">Project Design and Simulation</h2>
            <span className="ws-muted">Select an engineering mode to start</span>
          </div>

          <div className="pvsyst-launchpad">
            <Link
              href="/workspace/studio?layout=sheet&architecture=grid-tied"
              className="pvsyst-mode-card"
              data-mode="grid"
            >
              <div>
                <div className="pvsyst-mode-top">
                  <span className="pvsyst-mode-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 2v20M5 7h14M3 14h18M7 21l5-19 5 19" />
                    </svg>
                  </span>
                  <span className="pvsyst-mode-badge">Grid-Tied C&I</span>
                </div>
                <h3 className="pvsyst-mode-title">Grid-Connected</h3>
                <p className="pvsyst-mode-subtitle">Commercial & Industrial (C&I)</p>
                <p className="pvsyst-mode-desc">
                  Optimized for facilities on KPLC tariffs. Shave expensive peak-hour demand and self-consume daytime solar without batteries.
                </p>
                <ul className="pvsyst-mode-bullets">
                  <li>KPLC EPRA TOU tariffs (CI1 to CI5)</li>
                  <li>Zero export & reverse-power compliance</li>
                  <li>Peak demand shaving & tariff matching</li>
                </ul>
              </div>
              <span className="pvsyst-mode-cta">
                Launch Grid-Tied Sizing <span aria-hidden="true">→</span>
              </span>
            </Link>

            <Link
              href="/workspace/studio?layout=sheet&architecture=hybrid"
              className="pvsyst-mode-card"
              data-mode="hybrid"
            >
              <div>
                <div className="pvsyst-mode-top">
                  <span className="pvsyst-mode-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <rect x="2" y="7" width="16" height="12" rx="2" />
                      <path d="M6 11v4M12 11v4M18 10h2a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2" />
                    </svg>
                  </span>
                  <span className="pvsyst-mode-badge">Microgrid & BESS</span>
                </div>
                <h3 className="pvsyst-mode-title">Standalone & Hybrid</h3>
                <p className="pvsyst-mode-subtitle">Microgrid with Battery BESS</p>
                <p className="pvsyst-mode-desc">
                  Full off-grid or grid-interactive microgrids. Size LFP battery storage with ASTM Rainflow life and synchronize diesel generators with zero wet-stacking.
                </p>
                <ul className="pvsyst-mode-bullets">
                  <li>LFP battery bank sizing with ASTM Rainflow</li>
                  <li>Diesel generator sync (zero wet-stacking)</li>
                  <li>Blackout protection & critical circuit backup</li>
                </ul>
              </div>
              <span className="pvsyst-mode-cta">
                Launch Hybrid Sizing <span aria-hidden="true">→</span>
              </span>
            </Link>

            <Link
              href="/workspace/water"
              className="pvsyst-mode-card"
              data-mode="pumping"
            >
              <div>
                <div className="pvsyst-mode-top">
                  <span className="pvsyst-mode-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 2v6M8 8h8M6 14h12v7a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-7zM12 14v4" />
                    </svg>
                  </span>
                  <span className="pvsyst-mode-badge">Hydrogeology</span>
                </div>
                <h3 className="pvsyst-mode-title">Solar Water Pumping</h3>
                <p className="pvsyst-mode-subtitle">Boreholes & Irrigation</p>
                <p className="pvsyst-mode-desc">
                  Borehole hydrogeology, step-drawdown field tests, total dynamic head (TDH), and pump sizing for irrigation, community water and commercial sites.
                </p>
                <ul className="pvsyst-mode-bullets">
                  <li>Step-drawdown tests (SWL, PWL, yield)</li>
                  <li>Total dynamic head (TDH) & friction pipe losses</li>
                  <li>Daily water volume (m³/day) & pump curve matching</li>
                </ul>
              </div>
              <span className="pvsyst-mode-cta">
                Plan Water Pumping <span aria-hidden="true">→</span>
              </span>
            </Link>
          </div>
        </section>
      )}

      <div className="pvsyst-layout-grid">
        <section className="home-continue" aria-labelledby="home-continue-title">
          <div className="home-continue-heading">
            <h2 id="home-continue-title">Recent projects</h2>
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
                        {kind.icon} {kind.label}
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
            <p className="ws-muted">No projects yet. Select a mode above to start your first design.</p>
          )}

          <div className="home-start-templates">
            <span>Or start from a benchmark site:</span>
            {BENCHMARK_TEMPLATES.map((item) => (
              <Link key={item.template} href={`/workspace/studio?template=${item.template}`}>
                {item.label}
              </Link>
            ))}
          </div>
        </section>

        <aside className="pvsyst-utilities-dock" aria-label="Engineering utilities and databases">
          <div className="pvsyst-dock-card">
            <div className="pvsyst-dock-header">
              <span className="pvsyst-dock-icon" aria-hidden="true">🗄️</span>
              <div>
                <h3>Engineering Databases</h3>
                <p className="ws-muted">Validated Kenya datasets & equipment</p>
              </div>
            </div>
            <ul className="pvsyst-dock-list">
              <li>
                <Link href="/workspace/equipment">
                  <strong>Verified Equipment Catalog</strong>
                  <span>Tier-1 modules (Jinko, JA, LONGi), inverters & LFP BESS</span>
                </Link>
              </li>
              <li>
                <Link href="/workspace/electricity-prices">
                  <strong>EPRA Gazetted Tariffs</strong>
                  <span>KPLC Commercial (CI1 to CI5), Small Commercial & TOU rates</span>
                </Link>
              </li>
              <li>
                <Link href="/workspace/studio?layout=sheet#sheet-panel-b">
                  <strong>NASA POWER Climatology</strong>
                  <span>30-year satellite GHI, DNI and ambient temperatures</span>
                </Link>
              </li>
            </ul>
          </div>

          <div className="pvsyst-dock-card">
            <div className="pvsyst-dock-header">
              <span className="pvsyst-dock-icon" aria-hidden="true">⚙️</span>
              <div>
                <h3>Simulation Engines</h3>
                <p className="ws-muted">Calibrated dispatch & physics calculators</p>
              </div>
            </div>
            <ul className="pvsyst-dock-list">
              <li>
                <Link href="/workspace/studio?layout=sheet#sheet-panel-g">
                  <strong>8,760h Energy Balance</strong>
                  <span>Hour-by-hour dispatch, clipping, battery SoC & curtailment</span>
                </Link>
              </li>
              <li>
                <Link href="/workspace/water">
                  <strong>Borehole Hydrogeology Sizer</strong>
                  <span>Step-drawdown, dynamic water level & pump curve matching</span>
                </Link>
              </li>
              <li>
                <Link href="/workspace/quick-sizing">
                  <strong>Turnkey BoQ & Quotation</strong>
                  <span>Kenyan VAT, EPC logistics, BOS line items & RFQs</span>
                </Link>
              </li>
            </ul>
          </div>

          <div className="pvsyst-dock-card">
            <div className="pvsyst-dock-header">
              <span className="pvsyst-dock-icon" aria-hidden="true">🏢</span>
              <div>
                <h3>Workspace & Compliance</h3>
                <p className="ws-muted">{organization.name} · {organization.planTier.toUpperCase()} tier</p>
              </div>
            </div>
            <ul className="pvsyst-dock-list">
              <li>
                <Link href="/workspace/subscription">
                  <strong>Plan Quota & Allowance</strong>
                  <span>Manage scenario runs, seats & export capabilities</span>
                </Link>
              </li>
              <li>
                <Link href="/workspace/support">
                  <strong>EPRA Regulations 2023 Guide</strong>
                  <span>Compliance rules, licensing classes & engineering notes</span>
                </Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>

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
        <p className="ws-muted">PVsyst-calibrated solar engineering, microgrid dispatch and borehole water pumping in one workspace.</p>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent organization={context.organization} />
      </Suspense>
    </main>
  );
}
