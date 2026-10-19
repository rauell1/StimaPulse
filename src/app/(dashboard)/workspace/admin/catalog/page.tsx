import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isCatalogAdmin } from "@/lib/catalog-admin";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { CATALOG_VERSION } from "@/domain/sizing/catalog";
import { EquipmentTabBar } from "@/features/workspace/components/equipment-tab-bar";
import { canSeeCatalogTab } from "@/features/workspace/equipment-tabs";
import { CatalogEditor } from "./catalog-editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Catalog and prices", robots: { index: false } };

export default async function AdminCatalogPage() {
  const { data: session } = await auth.getSession();
  const context = await getWorkspaceContext();
  if (!session?.user) redirect("/auth/sign-in");
  
  const isGlobalAdmin = isCatalogAdmin(session.user.email);
  const canManageOrganizationCatalog =
    context?.organization?.role === "owner" || context?.organization?.role === "admin";

  const catalog = await loadSizingCatalog(isGlobalAdmin ? null : context?.organization?.id ?? null, "KE");
  const { governance } = catalog;
  // A live row older than the code's catalog version means the next deploy
  // will seed a newer row and this one stops being served, taking any
  // operator price edits with it.
  const supersededByCode = isGlobalAdmin && catalog.version !== CATALOG_VERSION;

  return (
    <main className="admin-catalog-page">
      <header className="admin-catalog-header">
        <p className="eyebrow"><span /> Equipment</p>
        <h1>Catalog and prices</h1>
        <p>
          Edit inverters, panels, and batteries in the live sizing catalog.
          Saved changes apply to every full assessment immediately.
        </p>
        <p className="admin-catalog-version">
          <span title={`Catalog version ${catalog.version}`}>
            {governance.operatorEditedAt
              ? `Prices last edited ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(governance.operatorEditedAt))} EAT`
              : "Using the standard catalog, no edits yet"}
          </span>
        </p>
      </header>

      <EquipmentTabBar active="catalog" showCatalog={canSeeCatalogTab(context?.organization?.role, isGlobalAdmin)} />

      {supersededByCode && (
        <p role="alert" className="admin-catalog-warning">
          This row is version <code>{catalog.version}</code> but the code ships{" "}
          <code>{CATALOG_VERSION}</code>. The next deploy seeds the newer
          version and stops serving this row, discarding edits made here.
          Export a snapshot before deploying.
        </p>
      )}

      <CatalogEditor
        inverters={catalog.inverters}
        panels={catalog.panels}
        batteries={catalog.batteries}
        evChargers={catalog.evChargers || []}
        costBook={catalog.costBook}
        auditLog={governance.auditLog ?? []}
        isReadOnly={!isGlobalAdmin && !canManageOrganizationCatalog}
      />
    </main>
  );
}
