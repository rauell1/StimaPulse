import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { isPrivacyAdminEmail } from "@/features/privacy-consent/admin";
import { PrivacyComplianceDashboard } from "@/features/privacy-consent/components/PrivacyComplianceDashboard";

export const dynamic = "force-dynamic";

export default async function WorkspacePrivacyCompliancePage() {
  const { data: session } = await auth.getSession();
  if (!isPrivacyAdminEmail(session?.user?.email)) notFound();

  return <PrivacyComplianceDashboard />;
}
