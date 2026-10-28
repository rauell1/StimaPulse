import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { latestScenarioPerSite } from "@/features/workspace/scenario-queries";
import { getCustomer, listCustomerOptions } from "@/features/customers/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";
import { ProjectCreateDialog } from "@/features/workspace/components/project-create-dialog";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { ProjectCard } from "@/features/workspace/components/project-card";
import { CustomerDeleteButton, CustomerForm } from "@/features/customers/components/customer-form";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const marketLabel = (code: string) =>
  SUPPORTED_MARKETS.find((market) => market.countryCode === code)?.label ?? code;

async function CustomerProjects({
  organizationId,
  customer,
  canEdit,
  canDelete,
}: {
  organizationId: string;
  customer: { id: string; name: string };
  canEdit: boolean;
  canDelete: boolean;
}) {
  const result = await safeQuery("customer projects", () =>
    Promise.all([
      listSites(organizationId, { customerId: customer.id }),
      latestScenarioPerSite(organizationId),
      listCustomerOptions(organizationId),
    ]),
  );
  if (!result.ok) return <DegradedNotice />;
  const [projects, latestBySite, customerOptions] = result.data;

  if (projects.length === 0) {
    return (
      <div className="ws-empty">
        <h2>No projects for {customer.name} yet.</h2>
        <p className="ws-muted">Start their first design. When you save it, it becomes their first project here.</p>
      </div>
    );
  }
  return (
    <ul className="project-card-grid">
      {projects.map((site) => (
        <ProjectCard
          key={site.id}
          site={site}
          latest={latestBySite.get(site.id)}
          marketLabel={marketLabel(site.countryCode)}
          canEdit={canEdit}
          canDelete={canDelete}
          customers={customerOptions}
          showCustomer={false}
        />
      ))}
    </ul>
  );
}

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");
  const { customerId } = await params;
  if (!UUID.test(customerId)) notFound();

  const lookup = await safeQuery("customer", () => getCustomer(organization.id, customerId));
  if (!lookup.ok) return <main><DegradedNotice /></main>;
  const customer = lookup.data;
  if (!customer) notFound();

  const { new: openNew } = await searchParams;
  const canEdit = organization.role !== "viewer";
  const canDelete = organization.role === "owner" || organization.role === "admin";

  return (
    <main>
      <nav className="ws-breadcrumb" aria-label="Breadcrumb">
        <Link className="text-link" href="/workspace/customers">Customers</Link>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">{customer.name}</span>
      </nav>
      <header className="ws-header projects-header">
        <div>
          <p className="eyebrow"><span /> Customer</p>
          <h1>{customer.name}</h1>
          <ul className="customer-contact">
            {customer.contactName && <li>{customer.contactName}</li>}
            {customer.phone && <li><a className="text-link" href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}>{customer.phone}</a></li>}
            {customer.email && <li><a className="text-link" href={`mailto:${customer.email}`}>{customer.email}</a></li>}
          </ul>
        </div>
        {canEdit && (
          <div className="scenario-toolbar projects-header-actions">
          <Link className="primary-button" href={`/workspace/studio?customer=${customer.id}`}>Start a new design</Link>
          <ProjectCreateDialog
            defaultOpen={openNew === "1"}
            buttonLabel="New empty project"
            buttonClassName="secondary-button"
            title={`New project for ${customer.name}`}
            description="Give it a name and choose what to plan. You can change the details later."
          >
            <NewSiteForm fixedCustomer={{ id: customer.id, name: customer.name }} />
          </ProjectCreateDialog>
          </div>
        )}
      </header>

      <section className="projects-section" aria-labelledby="customer-projects-title">
        <div className="projects-section-heading">
          <h2 id="customer-projects-title">Projects</h2>
        </div>
        <Suspense fallback={<SkeletonCards label={`Loading projects for ${customer.name}`} />}>
          <CustomerProjects
            organizationId={organization.id}
            customer={customer}
            canEdit={canEdit}
            canDelete={canDelete}
          />
        </Suspense>
      </section>

      <details className="customer-details ws-card">
        <summary>Customer details{customer.notes ? " and notes" : ""}</summary>
        {canEdit ? (
          <>
            <CustomerForm customer={customer} />
            {canDelete && <CustomerDeleteButton customerId={customer.id} />}
          </>
        ) : (
          <p className="ws-muted">{customer.notes ?? "No notes."}</p>
        )}
      </details>
    </main>
  );
}
