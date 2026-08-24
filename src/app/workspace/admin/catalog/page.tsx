import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isCatalogAdmin } from "@/lib/catalog-admin";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { CATALOG_VERSION } from "@/domain/sizing/catalog";
import { CatalogEditor } from "./catalog-editor";

export const dynamic = "force-dynamic";

export default async function AdminCatalogPage() {
  const { data: session } = await auth.getSession();
  const context = await getWorkspaceContext();
  if (!session?.user) redirect("/auth/sign-in");
  
  const isGlobalAdmin = isCatalogAdmin(session.user.email);
  if (!isGlobalAdmin && !context?.organization) {
    redirect("/workspace");
  }

  const catalog = await loadSizingCatalog(isGlobalAdmin ? null : context?.organization?.id ?? null, "KE");
  const { governance } = catalog;
  // A live row older than the code's catalog version means the next deploy
  // will seed a newer row and this one stops being served, taking any
  // operator price edits with it.
  const supersededByCode = catalog.version !== CATALOG_VERSION;

  return (
    <div style={{ padding: "24px 32px", maxWidth: "1400px", margin: "0 auto" }}>
      <div style={{ marginBottom: "20px" }}>
        <h1 style={{ margin: "0 0 4px", fontSize: "22px", fontWeight: 700 }}>
          Catalog Editor
        </h1>
        <p style={{ margin: 0, fontSize: "14px", color: "var(--text-muted, #666)" }}>
          Edit inverters, panels, and batteries in the live sizing catalog.
          Saved changes apply to every new assessment immediately.
        </p>
        <p style={{ margin: "8px 0 0", fontSize: "13px", color: "var(--text-muted, #666)" }}>
          Serving <code>{catalog.version}</code>
          {governance.operatorEditedAt
            ? ` · last edited ${new Date(governance.operatorEditedAt).toLocaleString()}`
            : " · no operator edits yet"}
        </p>
      </div>

      {supersededByCode && (
        <p
          role="alert"
          style={{
            margin: "0 0 16px",
            padding: "10px 14px",
            borderRadius: 8,
            border: "1px solid #e5d5a8",
            background: "#fcf9f2",
            color: "#6d5713",
            fontSize: "13px",
          }}
        >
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
        costBook={catalog.costBook}
        auditLog={governance.auditLog ?? []}
      />
    </div>
  );
}
