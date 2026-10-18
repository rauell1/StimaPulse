import { ProjectCreateDialog } from "@/features/workspace/components/project-create-dialog";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getOverviewStats,
  getWorkspaceContext,
  listSites,
  listPortfolioRuns,
} from "@/features/workspace/queries";
import {
  latestScenarioPerSite,
  listScenarios,
} from "@/features/workspace/scenario-queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { SiteSystemsForm } from "@/features/workspace/components/site-systems-form";
import { SiteDeleteButton } from "@/features/workspace/components/site-delete-button";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { nextStepFor, presentNextStep } from "@/features/workspace/next-step";
import {
  enabledSystemIds,
  hasEnergySystems,
  systemById,
} from "@/features/workspace/systems";

export const dynamic = "force-dynamic";

export const metadata = { title: "Projects" };

function ProjectsSkeleton() {
  return (
    <SkeletonCards label="Loading your projects and saved options" />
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
      listPortfolioRuns(organizationId),
    ]),
  );
  if (!listsResult.ok) return <DegradedNotice />;
  const [siteList, scenarioPage, latestScenarioBySite, portfolioRuns] = listsResult.data;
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
        <section className="ws-stats workspace-section-spaced" aria-label="Portfolio totals">
          <article><strong>{portfolioRuns.length}</strong><span>assessed options</span></article>
          <article><strong>{Math.round(totals.solarKwhDay).toLocaleString("en")}</strong><span>solar kWh/day</span></article>
          {totals.co2AvoidedKgYear > 0 && <article><strong>{Math.round(totals.co2AvoidedKgYear).toLocaleString("en")}</strong><span>kg CO₂ avoided/year</span></article>}
        </section>
      )}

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
                ? "Select New project to create your first one. It will hold the site details, options, recommendations and proposals."
                : "Your role is view-only; ask an organization member to create the first project."}
            </p>
          </div>
        ) : (
          <ul className="project-card-grid">
            {siteList.map((site) => {
              const latest = latestScenarioBySite.get(site.id);
              const next = latest ? presentNextStep(nextStepFor(latest)) : null;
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
                          : `${site.scenarioCount} saved ${site.scenarioCount === 1 ? "option" : "options"}`}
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
                        {next.primary ? (
                          <Link className="primary-button" href={next.primary.href}>{next.primary.label}</Link>
                        ) : (
                          <span className="ws-badge" role="status">{next.status}</span>
                        )}
                        {next.secondary && (
                          <Link className="text-link" href={next.secondary.href}>{next.secondary.label}</Link>
                        )}
                      </>
                    ) : hasEnergySystems(site) ? (
                      <Link className="primary-button" href={`/workspace/plan?site=${site.id}`}>Start assessment</Link>
                    ) : null}
                    {site.waterPumpingEnabled && <Link className="text-link" href={`/workspace/water?site=${site.id}`}>Open water plan</Link>}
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
              <h2>Recent options</h2>
            </div>
            <p className="ws-muted">Open an earlier option or <Link href="/workspace/projects/compare">compare two options side by side</Link>.</p>
          </div>
          {compareWith && (
            <p className="plan-step-note" role="status">
              Choose the second option to compare, or <Link href="/workspace/projects">cancel</Link>.
            </p>
          )}
          <ul className="assessment-list">
            {scenarioPage.items.map((scenario) => (
              <li key={scenario.id}>
                <div>
                  <h3><Link href={`/workspace/projects/${scenario.id}`}>{scenario.name}</Link></h3>
                  <p>{scenario.siteName && scenario.siteName.trim().toLowerCase() !== scenario.name.trim().toLowerCase() ? `${scenario.siteName} · ` : ""}{{ draft: "Draft", active: "Saved", archived: "Archived" }[scenario.status] ?? scenario.status}</p>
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
              View older options →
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
  searchParams: Promise<{ cursor?: string; compare?: string; new?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const params = await searchParams;
  const canCreate = organization.role !== "viewer";
  // Open the create form straight away when asked to, or when there is
  // nothing else on the page to do yet.
  let openCreate = params.new === "1";
  if (canCreate && !openCreate) {
    try {
      openCreate = (await getOverviewStats(organization.id)).siteCount === 0;
    } catch {
      openCreate = false;
    }
  }

  return (
    <main>
      <header className="ws-header projects-header">
        <div>
          <p className="eyebrow"><span /> Projects</p>
          <h1>Your projects.</h1>
          <p className="ws-muted">Choose a project and StimaPulse will show you the next step.</p>
        </div>
        {canCreate && (
          <ProjectCreateDialog defaultOpen={openCreate}>
            <NewSiteForm />
          </ProjectCreateDialog>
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
