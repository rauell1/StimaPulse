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
  return <main className="micro-page"><header className="ws-header"><h1>Microinverter sizing and quotation</h1><p className="ws-muted">A separate AC-coupled planning calculator. Enter verified equipment specifications and supplier prices; results update as you type. It does not add equipment to a central-inverter assessment.</p></header><EquipmentTabBar active="microinverters" showCatalog={canSeeCatalogTab(context.organization.role, isCatalogAdmin(session?.user?.email))} /><MicroinverterCalculator /></main>;
}
