import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema";
import { isVerifiedClean } from "@/lib/uploads/scan-policy";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { EquipmentEditor } from "@/features/equipment/editor";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata = { title: "Equipment setup" };
export default async function EquipmentPage({ searchParams }: { searchParams: Promise<{ region?: string }> }) {
  const { data: session } = await auth.getSession();
  const context = await getWorkspaceContext();
  if (!session?.user || !context?.organization) redirect("/auth/sign-in");
  const organizationId = context.organization.id;
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "equipment.read", { organizationId })) redirect("/workspace");
  const params = await searchParams;
  const region = SUPPORTED_MARKETS.some(market => market.countryCode === params.region) ? params.region! : "KE";
  const catalog = await loadSizingCatalog(organizationId, region);
  const assets = await db().select({ id: uploadedAssets.id, fileName: uploadedAssets.fileName, scanStatus: uploadedAssets.scanStatus, scanVerifiedAt: uploadedAssets.scanVerifiedAt }).from(uploadedAssets).where(and(eq(uploadedAssets.organizationId, organizationId), isNull(uploadedAssets.deletedAt))).orderBy(desc(uploadedAssets.createdAt)).limit(100);
  return <main><header className="ws-header"><p className="eyebrow"><span /> Equipment setup</p><h1>Your inverters, batteries and panels.</h1><p>Capture the exact ratings before changing equipment. Assessments use the selected revision and saved reports retain their original specifications.</p><p>Monitoring connections, firmware and physical device settings need a separate supported integration.</p></header><EquipmentEditor key={`${region}-${catalog.version}`} catalog={catalog} region={region} assets={assets.filter(isVerifiedClean).map(asset => ({ id: asset.id, fileName: asset.fileName }))} canEdit={can(actor, "equipment.manage", { organizationId })} /></main>;
}
