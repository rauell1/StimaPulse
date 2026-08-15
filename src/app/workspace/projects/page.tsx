import { Suspense } from "react";
import Link from "next/link";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { listScenarios } from "@/features/workspace/scenario-queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { SiteSystemsForm } from "@/features/workspace/components/site-systems-form";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";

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
    ]),
  );
  if (!listsResult.ok) return <DegradedNotice />;
  const [siteList, scenarioPage] = listsResult.data;
  const marketLabel = (code: string) =>
    SUPPORTED_MARKETS.find((m) => m.countryCode === code)?.label ?? code;
  const systemsFor = (site: {
    solarEnabled: boolean;
    evChargingEnabled: boolean;
    gridEnabled: boolean;
    waterPumpingEnabled: boolean;
  }) => [
    site.solarEnabled ? "Solar" : null,
    site.evChargingEnabled ? "EV" : null,
    site.gridEnabled ? "Grid" : null,
    site.waterPumpingEnabled ? "Borehole" : null,
  ].filter((system): system is string => Boolean(system));

  return (
    <>
      <details className="advanced-disclosure">
        <summary>Saved options and comparisons</summary>
        <div className="advanced-content">
        {compareWith && (
          <p className="plan-step-note" role="status">
            Comparing - pick the second scenario below, or{" "}
            <Link href="/workspace/projects">cancel</Link>.
          </p>
        )}
        {scenarioPage.items.length === 0 ? (
          <p className="ws-muted">
            No saved options yet. Start a <Link href="/workspace/plan">guided assessment</Link>{" "}
            to create the first recommendation for a project.
          </p>
        ) : (
          <ul className="ws-site-list">
            {scenarioPage.items.map((s) => (
              <li key={s.id}>
                <div>
                  <h3>
                    <Link href={`/workspace/projects/${s.id}`}>{s.name}</Link>
                  </h3>
                  <p className="ws-muted">
                    {s.siteName} · v{s.assumptionVersion ?? "-"} · {s.status}
                  </p>
                  <div className="site-system-badges">
                    {systemsFor(s).map((system) => (
                      <span className="ws-badge" key={system}>{system}</span>
                    ))}
                  </div>
                </div>
                {compareWith && compareWith !== s.id ? (
                  <Link
                    className="ws-badge"
                    href={`/workspace/projects/compare?a=${compareWith}&b=${s.id}`}
                  >
                    Compare with this
                  </Link>
                ) : compareWith === s.id ? (
                  <span className="ws-badge">selected</span>
                ) : (
                  <Link className="ws-badge" href={`/workspace/projects?compare=${s.id}`}>
                    Compare…
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
        {scenarioPage.nextCursor && (
          <p>
            <Link
              className="text-link"
              href={`/workspace/projects?cursor=${encodeURIComponent(scenarioPage.nextCursor)}${compareWith ? `&compare=${compareWith}` : ""}`}
            >
              Older scenarios →
            </Link>
          </p>
        )}
        </div>
      </details>

      <section aria-label="Projects">
        <h2>Your projects</h2>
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
          <ul className="ws-site-list site-data-list">
            {siteList.map((site) => (
              <li key={site.id}>
                <div>
                  <h3>{site.name}</h3>
                  <p className="ws-muted">
                    {marketLabel(site.countryCode)} · {site.timezone}
                  </p>
                  <div className="site-system-badges">
                    {systemsFor(site).map((system) => (
                      <span className="ws-badge" key={system}>{system}</span>
                    ))}
                  </div>
                  {canCreate && (
                    <details className="advanced-disclosure">
                      <summary>Project systems</summary>
                      <div className="advanced-content"><SiteSystemsForm site={site} /></div>
                    </details>
                  )}
                </div>
                <div className="site-data-links">
                  {(site.gridEnabled || site.solarEnabled || site.evChargingEnabled) && (
                    <Link href="/workspace/plan">Start assessment ({site.scenarioCount} saved)</Link>
                  )}
                  {site.waterPumpingEnabled && <Link href="/workspace/water">Water system</Link>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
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
  if (!context || !organization) return null;

  const params = await searchParams;
  const canCreate = organization.role !== "viewer";

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Projects
        </p>
        <h1>Your client projects.</h1>
        <p className="ws-muted">Open a project to assess options, review the recommendation and prepare a proposal.</p>
      </header>

      {canCreate && (
        <details className="advanced-disclosure site-wizard-card">
          <summary>Create a new project</summary>
          <div className="advanced-content">
          <div className="site-wizard-card-header">
            <div>
              <h2>Project location and systems</h2>
              <p className="ws-muted">Start with a name and location. Refine technical details during the assessment.</p>
            </div>
          </div>
          <NewSiteForm />
          </div>
        </details>
      )}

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
