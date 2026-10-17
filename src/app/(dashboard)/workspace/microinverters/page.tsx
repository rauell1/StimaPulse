import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { MicroinverterCalculator } from "@/features/workspace/components/microinverter-calculator";
export const metadata = { title: "Microinverter sizing" };
export default async function MicroinvertersPage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  return <main><Link className="text-link" href="/workspace/plan">Back to assessment</Link><h1>Microinverter sizing and quotation</h1><p>Separate AC-coupled planning calculator. Enter verified equipment specifications and supplier prices. It does not add equipment to a central-inverter assessment.</p><MicroinverterCalculator /></main>;
}
