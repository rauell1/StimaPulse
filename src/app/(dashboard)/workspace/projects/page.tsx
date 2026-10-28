import { ProjectCreateDialog } from "@/features/workspace/components/project-create-dialog";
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
} from "@/features/workspace/scenario-queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { ProjectCard } from "@/features/workspace/components/project-card";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { listCustomerOptions } from "@/features/customers/queries";
import { customersReady } from "@/features/customers/availability";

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
  canDelete,
}: {
  organizationId: string;
  cursor?: string;
  compareWith?: string;
  canCreate: boolean;
  canDelete: boolean;
}) {
  const listsResult = await safeQuery("projects lists", () =>
    Promise.all([
      listSites(organizationId),
      listScenarios(organizationId, cursor),
      latestScenarioPerSite(organizationId),
      listPortfolioRuns(organizationId),
      listCustomerOptions(organizationId),
    ]),
  );
  if (!listsResult.ok) return <DegradedNotice />;
  const [siteList, scenarioPage, latestScenarioBySite, portfolioRuns, customerOptions] = listsResult.data;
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
                ? "Start a new design: draw the site, see the savings, then save it here as your first project."
                : "Your role is view-only; ask an organization member to create the first project."}
            </p>
            {canCreate && <Link className="primary-button" href="/workspace/studio">Start a new design</Link>}
          </div>
        ) : (
          <ul className="project-card-grid">
            {siteList.map((site) => (
              <ProjectCard
                key={site.id}
                site={site}
                latest={latestScenarioBySite.get(site.id)}
                marketLabel={marketLabel(site.countryCode)}
                canEdit={canCreate}
                canDelete={canDelete}
                customers={customerOptions}
              />
            ))}
          </ul>
        )}
      </section>

      {scenarioPage.items.length > 0 && (
        <section className="saved-assessments" aria-label="Saved assessments">
          <div className="projects-section-heading">
            <div>
              <p className="eyebrow"><span /> Saved work</p>
              <h2>Reopen or compare</h2>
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
  const canDelete = organization.role === "owner" || organization.role === "admin";
  const customersEnabled = await customersReady();
  const customerOptions = canCreate && customersEnabled
    ? await safeQuery("customer options", () => listCustomerOptions(organization.id))
    : null;
  // New projects normally start in the Design studio, which saves the project
  // with its first design; the empty-project form opens only when asked for.
  const openCreate = params.new === "1";

  return (
    <main>
      <header className="ws-header projects-header">
        <div>
          <p className="eyebrow"><span /> Projects</p>
          <h1>Your projects.</h1>
          <p className="ws-muted">Open a project to see its next step. Save, reopen and compare your designs here.</p>
        </div>
        {canCreate && (
          <div className="scenario-toolbar projects-header-actions">
            <Link className="primary-button" href="/workspace/studio">Start a new design</Link>
            <ProjectCreateDialog defaultOpen={openCreate} buttonClassName="secondary-button" buttonLabel="New empty project">
            <NewSiteForm customers={customerOptions?.ok ? customerOptions.data : []} customersEnabled={customersEnabled} />
            </ProjectCreateDialog>
          </div>
        )}
      </header>

      <Suspense fallback={<ProjectsSkeleton />}>
        <ProjectsListContent
          organizationId={organization.id}
          cursor={params.cursor}
          compareWith={params.compare}
          canCreate={canCreate}
          canDelete={canDelete}
        />
      </Suspense>
    </main>
  );
}
