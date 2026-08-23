import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getWorkspaceContext,
  listSites,
  listPortfolioRuns,
} from "@/features/workspace/queries";
import {
  latestScenarioPerSite,
  listScenarios,
  mostActionableScenario,
} from "@/features/workspace/scenario-queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { ContinueHero } from "@/features/workspace/components/continue-hero";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { SiteSystemsForm } from "@/features/workspace/components/site-systems-form";
import { SiteDeleteButton } from "@/features/workspace/components/site-delete-button";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { nextStepFor } from "@/features/workspace/next-step";
import {
  enabledSystemIds,
  hasEnergySystems,
  systemById,
} from "@/features/workspace/systems";

export const dynamic = "force-dynamic";

export const metadata = { title: "Projects | SafariCharge V2.1" };

function ProjectsSkeleton() {
  return (
    <section aria-label="Loading projects" className="ws-card">
      <h2>Projects</h2>
      <p className="ws-muted">Loading your projects and saved options...</p>
    </section>
  );
}

async function ProjectsListContent({
  organizationId,
  cursor,
  compareWith,
  canCreate,
}: {
  organizationId: string;
  cursor?: string;
  compareWith?: string;
  canCreate: boolean;
}) {
  const listsResult = await safeQuery("projects lists", () =>
    Promise.all([
      listSites(organizationId),
      listScenarios(organizationId, cursor),
      latestScenarioPerSite(organizationId),
      mostActionableScenario(organizationId),
      listPortfolioRuns(organizationId),
    ]),
  );
  if (!listsResult.ok) return <DegradedNotice />;
  const [siteList, scenarioPage, latestScenarioBySite, heroScenario, portfolioRuns] = listsResult.data;
  const marketLabel = (code: string) =>
    SUPPORTED_MARKETS.find((m) => m.countryCode === code)?.label ?? code;

  const totals = portfolioRuns.reduce(
    (total, run) => ({
      solarKwhDay: total.solarKwhDay + run.outputs.dispatch.solarKwhDay,
      co2AvoidedKgYear: total.co2AvoidedKgYear + (run.outputs.financial.co2AvoidedKgYear ?? 0),
    }),
    { solarKwhDay: 0, co2AvoidedKgYear: 0 },
  );

  return (
    <>
      {portfolioRuns.length > 0 && (
        <section className="ws-stats" aria-label="Portfolio totals" style={{ marginBottom: 32 }}>
          <article><strong>{portfolioRuns.length}</strong><span>assessed options</span></article>
          <article><strong>{totals.solarKwhDay.toFixed(0)}</strong><span>solar kWh/day</span></article>
          <article><strong>{totals.co2AvoidedKgYear.toFixed(0)}</strong><span>kg CO2 avoided/year</span></article>
        </section>
      )}

      <ContinueHero scenario={heroScenario} />

      <section className="projects-section" aria-label="Projects">
        <div className="projects-section-heading">
          <div>
            <p className="eyebrow"><span /> Your projects</p>
            <h2>All projects</h2>
          </div>
        </div>
        {siteList.length === 0 ? (
          <div className="ws-empty">
            <h2>No projects yet.</h2>
            <p className="ws-muted">
              {canCreate
                ? "Create your first project above. It will hold the site details, options, recommendations and proposals."
                : "Your role is view-only; ask an organization member to create the first project."}
            </p>
          </div>
        ) : (
          <ul className="project-card-grid">
            {siteList.map((site) => {
              const latest = latestScenarioBySite.get(site.id);
              const next = latest ? nextStepFor(latest) : null;
              return (
                <li className="project-card" key={site.id}>
                  <div className="project-card-main">
                    <div className="project-card-heading">
                      <div>
                        <h3>{site.name}</h3>
                        <p className="ws-muted">{marketLabel(site.countryCode)}</p>
                      </div>
                      <span className="project-count">
                        {site.scenarioCount === 0
                          ? "Not assessed"
                          : `${site.scenarioCount} saved ${site.scenarioCount === 1 ? "assessment" : "assessments"}`}
                      </span>
                    </div>
                    <div className="site-system-badges">
                      {enabledSystemIds(site).map((id) => (
                        <span className="ws-badge" key={id}>{systemById(id).shortLabel}</span>
                      ))}
                    </div>
                  </div>
                  <div className="project-card-actions">
                    {next ? (
                      <>
                        <Link className="primary-button" href={next.href}>{next.label}</Link>
                        {next.kind === "review-recommendation" && (
                          <Link className="text-link" href={next.proposal.href}>{next.proposal.label}</Link>
                        )}
                      </>
                    ) : hasEnergySystems(site) ? (
                      <Link className="primary-button" href="/workspace/plan">Start assessment</Link>
                    ) : null}
                    {site.waterPumpingEnabled && <Link className="text-link" href="/workspace/water">Open water plan</Link>}
                    {canCreate && (
                      <details className="project-settings">
                        <summary>Change included systems</summary>
                        <SiteSystemsForm site={site} />
                      </details>
                    )}
                    {canCreate && <SiteDeleteButton siteId={site.id} />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {scenarioPage.items.length > 0 && (
        <section className="saved-assessments" aria-label="Saved assessments">
          <div className="projects-section-heading">
            <div>
              <p className="eyebrow"><span /> Saved work</p>
              <h2>Recent assessments</h2>
            </div>
            <p className="ws-muted">Open an earlier assessment or compare two options.</p>
          </div>
          {compareWith && (
            <p className="plan-step-note" role="status">
              Choose the second assessment to compare, or <Link href="/workspace/projects">cancel</Link>.
            </p>
          )}
          <ul className="assessment-list">
            {scenarioPage.items.map((scenario) => (
              <li key={scenario.id}>
                <div>
                  <h3><Link href={`/workspace/projects/${scenario.id}`}>{scenario.name}</Link></h3>
                  <p>{scenario.siteName} · {scenario.status}</p>
                </div>
                {compareWith && compareWith !== scenario.id ? (
                  <Link className="text-link" href={`/workspace/projects/compare?a=${compareWith}&b=${scenario.id}`}>Compare with this</Link>
                ) : compareWith === scenario.id ? (
                  <span className="ws-badge">Selected</span>
                ) : (
                  <Link className="text-link" href={`/workspace/projects?compare=${scenario.id}`}>Compare</Link>
                )}
              </li>
            ))}
          </ul>
          {scenarioPage.nextCursor && (
            <Link className="text-link" href={`/workspace/projects?cursor=${encodeURIComponent(scenarioPage.nextCursor)}${compareWith ? `&compare=${compareWith}` : ""}`}>
              View older assessments →
            </Link>
          )}
        </section>
      )}
    </>
  );
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string; compare?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const params = await searchParams;
  const canCreate = organization.role !== "viewer";

  return (
    <main>
      <header className="ws-header projects-header">
        <div>
          <p className="eyebrow"><span /> Projects</p>
          <h1>Your projects.</h1>
          <p className="ws-muted">Choose a project and SafariCharge will show you the next step.</p>
        </div>
        {canCreate && (
          <details className="project-create">
            <summary>New project</summary>
          <div className="advanced-content">
              <div className="site-wizard-card-header">
                <h2>Create a project</h2>
                <p className="ws-muted">Start with a name and location. You can change the details later.</p>
              </div>
              <NewSiteForm />
          </div>
          </details>
        )}
      </header>

      <Suspense fallback={<ProjectsSkeleton />}>
        <ProjectsListContent
          organizationId={organization.id}
          cursor={params.cursor}
          compareWith={params.compare}
          canCreate={canCreate}
        />
      </Suspense>
    </main>
  );
}
