import { redirect } from "next/navigation";
import WorkspaceAccountPage from "../(dashboard)/workspace/account/page";
import { getWorkspaceContext } from "@/features/workspace/queries";
import "../(dashboard)/workspace/workspace.css";

export { metadata } from "../(dashboard)/workspace/account/page";

// Account privacy/security controls must be available before workspace
// onboarding, so people without an organization keep this standalone page.
// Everyone else uses the same page inside the workspace, with navigation.
export default async function AccountPage(props: { searchParams: Promise<{ deletion?: string }> }) {
  const context = await getWorkspaceContext();
  if (context?.organization) {
    const { deletion } = await props.searchParams;
    redirect(deletion ? `/workspace/account?deletion=${encodeURIComponent(deletion)}` : "/workspace/account");
  }
  return <div id="main-content" tabIndex={-1} className="workspace-standalone shell">{await WorkspaceAccountPage(props)}</div>;
}
