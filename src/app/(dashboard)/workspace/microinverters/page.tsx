import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isCatalogAdmin } from "@/lib/catalog-admin";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { MicroinverterCalculator } from "@/features/workspace/components/microinverter-calculator";
import { EquipmentTabBar } from "@/features/workspace/components/equipment-tab-bar";
import { canSeeCatalogTab } from "@/features/workspace/equipment-tabs";
export const metadata = { title: "Microinverter calculator" };
export default async function MicroinvertersPage() {
  const [{ data: session }, context] = await Promise.all([auth.getSession(), getWorkspaceContext()]);
  if (!context?.organization) redirect("/auth/sign-in");
  return <main><header className="ws-header"><p className="eyebrow"><span /> Equipment</p><h1>Microinverter sizing and quotation</h1><p className="ws-muted">Separate AC-coupled planning calculator. Enter verified equipment specifications and supplier prices. It does not add equipment to a central-inverter assessment.</p></header><EquipmentTabBar active="microinverters" showCatalog={canSeeCatalogTab(context.organization.role, isCatalogAdmin(session?.user?.email))} /><MicroinverterCalculator /></main>;
}
