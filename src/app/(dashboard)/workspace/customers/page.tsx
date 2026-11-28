import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getOverviewStats, getWorkspaceContext } from "@/features/workspace/queries";
import { listCustomers } from "@/features/customers/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { SkeletonCards } from "@/features/workspace/components/page-skeleton";
import { ProjectCreateDialog } from "@/features/workspace/components/project-create-dialog";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { contactLine, projectCountLabel } from "@/features/customers/format";
import { CUSTOMERS_NOT_READY, customersReady } from "@/features/customers/availability";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };

/** Up to two initials for the customer's avatar, from the first letters of their name. */
function initials(name: string) {
  const letters = name.match(/\p{L}+/gu)?.slice(0, 2).map((word) => word[0]) ?? [];
  return letters.join("").toUpperCase() || "?";
}

async function CustomerListContent({ organizationId, search }: { organizationId: string; search?: string }) {
  const result = await safeQuery("customer list", () =>
    Promise.all([listCustomers(organizationId, search), getOverviewStats(organizationId)]),
  );
  if (!result.ok) return <DegradedNotice />;
  const [list, stats] = result.data;

  if (list.length === 0 && !search) {
    return (
      <div className="ws-empty">
        <h2>No customers yet.</h2>
        <p className="ws-muted">
          Add a customer to keep their projects together. Open them to start a new design that is saved under their name.
        </p>
        {stats.siteCount > 0 && (
          <p className="ws-muted">
            Your existing projects stay in <Link className="text-link" href="/workspace/projects">Projects</Link>. Assign them to a customer from Project settings.
          </p>
        )}
      </div>
    );
  }

  return (
    <section className="customers-section" aria-label="Customers">
      <div className="customers-toolbar">
        <p className="ws-muted customers-count">
          {search
            ? `${list.length} ${list.length === 1 ? "match" : "matches"} for “${search}”`
            : `${list.length} ${list.length === 1 ? "customer" : "customers"}`}
        </p>
        <form className="customer-search" role="search" action="/workspace/customers">
          <label className="visually-hidden" htmlFor="customer-search">Search customers</label>
          <input id="customer-search" name="q" type="search" defaultValue={search ?? ""} placeholder="Search by customer name" />
          <button className="customer-search-button" type="submit">Search</button>
          {search && <Link className="text-link" href="/workspace/customers">Clear</Link>}
        </form>
      </div>
      {list.length === 0 ? (
        <p className="ws-muted">No customer matches “{search}”.</p>
      ) : (
        <ul className="customer-list">
          {list.map((customer) => (
            <li key={customer.id}>
              <Link href={`/workspace/customers/${customer.id}`} className="customer-row">
                <span className="customer-avatar" aria-hidden="true">{initials(customer.name)}</span>
                <span className="customer-row-main">
                  <strong>{customer.name}</strong>
                  {contactLine(customer) && <span className="ws-muted">{contactLine(customer)}</span>}
                </span>
                <span className="customer-row-count" data-empty={customer.projectCount === 0 || undefined}>{projectCountLabel(customer.projectCount)}</span>
                <span className="customer-row-open" aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; new?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");
  const params = await searchParams;
  const canCreate = organization.role !== "viewer";
  const search = params.q?.trim().slice(0, 100) || undefined;
  const enabled = await customersReady();

  return (
    <main className="projects-page">
      <header className="ws-header projects-header">
        <div>
          <h1>Customers</h1>
          <p className="ws-muted">Keep each customer&apos;s projects together, and start new designs under their name.</p>
        </div>
        {canCreate && enabled && (
          <ProjectCreateDialog
            defaultOpen={params.new === "1"}
            buttonLabel="New customer"
            title="Add a customer"
            description="Only the name is needed. Add contact details now or later."
          >
            <CustomerForm />
          </ProjectCreateDialog>
        )}
      </header>
      {enabled ? (
        <Suspense fallback={<SkeletonCards label="Loading your customers" />}>
          <CustomerListContent organizationId={organization.id} search={search} />
        </Suspense>
      ) : (
        <p className="ws-card ws-muted" role="status">{CUSTOMERS_NOT_READY}</p>
      )}
    </main>
  );
}
