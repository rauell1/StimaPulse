import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { OnboardingForm } from "@/features/workspace/components/onboarding-form";
import { SignOutButton } from "./sign-out-button";
import { WorkspaceNavLinks } from "./nav-links";

export const dynamic = "force-dynamic";

/**
 * Workspace chrome: session check (defense in depth behind proxy.ts),
 * three-destination navigation, degraded banner, and first-run onboarding
 * when the user has no organization yet.
 */
export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/sign-in");

  return (
    <div className="workspace-page shell">
      <nav className="workspace-nav" aria-label="Workspace">
        <Link className="brand" href="/">
          <span>SafariCharge</span>
          <small>V2</small>
        </Link>
        {context.organization && <WorkspaceNavLinks />}
        <div className="workspace-nav-right">
          {context.organization && (
            <span className="workspace-org" title="Organization">
              {context.organization.name}
            </span>
          )}
          <SignOutButton />
        </div>
      </nav>

      {context.degraded && (
        <p className="ws-degraded" role="alert">
          The database is currently unreachable — your workspace is shown in a
          degraded state. Saved data is safe; try again shortly.
        </p>
      )}

      {context.organization || context.degraded ? (
        children
      ) : (
        <OnboardingForm />
      )}
    </div>
  );
}
