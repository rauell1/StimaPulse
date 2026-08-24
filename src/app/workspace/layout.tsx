import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isCatalogAdmin } from "@/lib/catalog-admin";
import { logger } from "@/lib/observability/logger";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { findClaimableImport } from "@/features/workspace/v1-claim";
import { normalizeEmailForClaim } from "@/features/workspace/claim-email";
import { OnboardingForm } from "@/features/workspace/components/onboarding-form";
import { V1ClaimCard } from "@/features/workspace/components/v1-claim-card";
import { LogoMark } from "@/features/brand/logo";
import { SignOutButton } from "./sign-out-button";
import { WorkspaceNavLinks } from "./nav-links";
import { AssistantWidget } from "@/features/assistant/assistant-widget";
import { OrganizationSwitcher } from "@/features/workspace/components/organization-switcher";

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
  logger.info("workspace-layout-auth-check", {
    sessionPresent: Boolean(context),
    hasOrg: Boolean(context?.organization),
    isDegraded: Boolean(context?.degraded),
    redirectDestination: context ? undefined : "/auth/sign-in",
  });
  if (!context) redirect("/auth/sign-in");

  const { data: adminSession } = await auth.getSession();
  const isAdminUser = isCatalogAdmin(adminSession?.user?.email);

  // First-run only: offer V1 data claiming before fresh-org creation.
  let claimAvailable = false;
  if (!context.organization && !context.degraded) {
    try {
      const { data: session } = await auth.getSession();
      const email = session?.user?.email;
      if (email && session.user.emailVerified === true) {
        claimAvailable =
          (await findClaimableImport(normalizeEmailForClaim(email))) !== null;
      }
    } catch {
      claimAvailable = false; // claiming is an enhancement, never a blocker
    }
  }

  return (
    <div className="workspace-page shell">
      <a href="#ws-main" className="skip-link">Skip to main content</a>
      <nav className="workspace-nav" aria-label="Workspace">
        <Link className="brand" href="/">
          <LogoMark size={28} />
          <span>SafariCharge</span>
          <small>V2.1</small>
        </Link>
        {context.organization && (
          <WorkspaceNavLinks isAdmin={isAdminUser} />
        )}
        <div className="workspace-nav-right">
          {context.organization && (
            <>
              <span className="workspace-org" title="Organization">
                {context.organization.name}
              </span>
              <OrganizationSwitcher
                activeId={context.organization.id}
                organizations={context.organizations}
              />
            </>
          )}
          <details className="account-menu">
            <summary>Profile</summary>
            <div className="account-menu-panel">
              <Link href="/workspace/account">Account settings</Link>
              <SignOutButton />
            </div>
          </details>
        </div>
      </nav>

      {context.degraded && (
        <p className="ws-degraded" role="alert">
          The database is currently unreachable - your workspace is shown in a
          degraded state. Saved data is safe; try again shortly.
        </p>
      )}

      {context.organization || context.degraded ? (
        <div id="ws-main">{children}</div>
      ) : (
        <div id="ws-main">
          {claimAvailable && <V1ClaimCard />}
          <OnboardingForm />
        </div>
      )}

      {context.organization && <AssistantWidget />}
    </div>
  );
}
