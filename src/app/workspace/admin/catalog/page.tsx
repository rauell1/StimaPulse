import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { CatalogEditor } from "./catalog-editor";

export const dynamic = "force-dynamic";

export default async function AdminCatalogPage() {
  const context = await getWorkspaceContext();
  if (!context || !context.organization) redirect("/auth/sign-in");
  if (context.organization.role !== "owner" && context.organization.role !== "admin") {
    redirect("/workspace");
  }

  const catalog = await loadSizingCatalog("KE");

  return (
    <div style={{ padding: "24px 32px", maxWidth: "1400px", margin: "0 auto" }}>
      <div style={{ marginBottom: "24px" }}>
        <h1 style={{ margin: "0 0 4px", fontSize: "22px", fontWeight: 700 }}>Catalog Editor</h1>
        <p style={{ margin: 0, fontSize: "14px", color: "var(--fg-muted, #666)" }}>
          Edit inverters, panels, and batteries in the active sizing catalog. Changes take effect immediately.
        </p>
      </div>
      <CatalogEditor
        inverters={catalog.inverters}
        panels={catalog.panels}
        batteries={catalog.batteries}
      />
    </div>
  );
}
