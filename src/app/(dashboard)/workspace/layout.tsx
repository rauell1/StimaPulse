import { LegalAcceptanceCard } from "@/features/legal/acceptance-card";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { systemAlerts } from "@/db/schema";
import { db } from "@/db";
import { eq } from "drizzle-orm";

import { logger } from "@/lib/observability/logger";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { findClaimableImport } from "@/features/workspace/v1-claim";
import { normalizeEmailForClaim } from "@/features/workspace/claim-email";
import { OnboardingForm } from "@/features/workspace/components/onboarding-form";
import { V1ClaimCard } from "@/features/workspace/components/v1-claim-card";
import { LogoMark } from "@/features/brand/logo";
import { SignOutButton } from "./sign-out-button";
import { WorkspaceBreadcrumb, WorkspaceMobileMenu, WorkspaceRail } from "./nav-links";
import { effectivePlan, PLANS } from "@/lib/billing/plans";
import { isSuperAdmin } from "@/lib/admin";
import { AssistantWidget } from "@/features/assistant/assistant-widget";
import { WorkspaceHelpGuide } from "@/features/help/workspace-help-guide";
import { WorkspaceQuickSearch } from "@/features/workspace/components/quick-search";
import { OrganizationSwitcher } from "@/features/workspace/components/organization-switcher";
import { ThemeToggle } from "@/features/theme/theme-toggle";
import { exitImpersonationAction } from "./admin/directory/actions";
import "./workspace.css";

export const dynamic = "force-dynamic";

/**
 * Workspace chrome: session check (defense in depth behind proxy.ts),
 * the workspace rail, degraded banner, and first-run onboarding
 * when the user has no organization yet.
 */
export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Independent lookups run together rather than one after another.
  const [context, globalAlertMessage] = await Promise.all([
    getWorkspaceContext(),
    // System alert banner (guarded because the table may not exist yet)
    Promise.resolve()
      .then(() => db().select().from(systemAlerts).where(eq(systemAlerts.isActive, true)).limit(1))
      .then((activeAlert) => activeAlert[0]?.message ?? null)
      // If the system_alerts table doesn't exist yet or DB is unavailable, skip the banner silently.
      .catch(() => null),
  ]);
  const userEmail = context?.user?.email ?? undefined;

  // Admin impersonation banner
  let impersonation: { orgId: string; orgName: string } | null = null;
  try {
    const jar = await cookies();
    const raw = jar.get("StimaPulse-admin-impersonating")?.value;
    if (raw) impersonation = JSON.parse(raw);
  } catch { /* ignore */ }

  const headerList = await headers();
  const currentPath = headerList.get("x-current-path");
  const nextParam =
    currentPath && currentPath.startsWith("/") && currentPath !== "/auth/sign-in"
      ? `?next=${encodeURIComponent(currentPath)}`
      : "";
  const redirectDestination = context ? undefined : `/auth/sign-in${nextParam}`;

  logger.info("workspace-layout-auth-check", {
    sessionPresent: Boolean(context),
    hasOrg: Boolean(context?.organization),
    isDegraded: Boolean(context?.degraded),
    redirectDestination,
  });
  if (!context) redirect(`/auth/sign-in${nextParam}`);
  const superAdmin = isSuperAdmin(userEmail);


  // First-run only: offer V1 data claiming before fresh-org creation.
  let claimAvailable = false;
  
  if (!context.organization && !context.degraded) {
    try {
      if (userEmail && context.user?.emailVerified === true) {
        
        claimAvailable =
          (await findClaimableImport(normalizeEmailForClaim(userEmail))) !== null;
      }
    } catch {
      claimAvailable = false;
    }
  }

  return (
    <div className="workspace-page">
      <a href="#ws-main" className="skip-link">Skip to main content</a>

      {/* Admin impersonation banner: purple and prominent */}
      {impersonation && (
        <div className="workspace-banner workspace-banner-impersonation" role="status">
          <span>Administrator view: you are looking at <strong>{impersonation.orgName}</strong> as that workspace.</span>
          <form action={exitImpersonationAction}>
            <button type="submit">
              Exit and return to your workspace
            </button>
          </form>
        </div>
      )}

      {/* System alert banner */}
      {globalAlertMessage && (
        <div className="workspace-banner workspace-banner-alert" role="status">
          {globalAlertMessage}
        </div>
      )}

      {context.organization ? (
        <div className="workspace-app">
          <WorkspaceRail
            role={context.organization.role}
            isSuperAdmin={superAdmin}
            organizationName={context.organization.name}
            organizationControl={context.organizations.length > 1
              ? <OrganizationSwitcher activeId={context.organization.id} organizations={context.organizations} />
              : undefined}
            userName={context.user?.name || userEmail || "Account"}
            userEmail={userEmail}
            planName={PLANS[effectivePlan(context.organization)].name}
            signOut={<SignOutButton />}
          />
          <div className="workspace-main-column">
            <header className="workspace-topbar">
              <div className="workspace-nav">
                <Link className="brand workspace-topbar-brand" href="/workspace" aria-label="StimaPulse workspace overview">
                  <LogoMark size={28} />
                  <span>StimaPulse</span>
                </Link>
                <WorkspaceBreadcrumb role={context.organization.role} isSuperAdmin={superAdmin} />
                <div className="workspace-nav-right">
                  <WorkspaceQuickSearch />
                  <ThemeToggle />
                  <WorkspaceHelpGuide />
                  <WorkspaceMobileMenu role={context.organization.role} isSuperAdmin={superAdmin} signOut={<SignOutButton />} />
                </div>
              </div>
            </header>
            {context.degraded && (
              <p className="ws-degraded" role="alert">
                The database is currently unreachable - your workspace is shown in a
                degraded state. Saved data is safe; try again shortly.
              </p>
            )}
            <div className="workspace-content" id="ws-main" tabIndex={-1}>{children}</div>
          </div>
        </div>
      ) : (
        <>
          <header className="workspace-topbar">
            <div className="workspace-nav shell">
              <Link className="brand" href="/workspace" aria-label="StimaPulse workspace overview">
                <LogoMark size={28} />
                <span>StimaPulse</span>
              </Link>
              <div className="workspace-nav-right">
                <details className="account-menu">
                  <summary aria-label="Account menu">
                    <span className="account-menu-name">{context.user?.name || userEmail || "Account"}</span>
                  </summary>
                  <div className="account-menu-panel">
                    {userEmail && <p className="account-menu-email">{userEmail}</p>}
                    <Link href="/workspace/account">Account settings</Link>
                    <Link href="/">Public website</Link>
                    <SignOutButton />
                  </div>
                </details>
              </div>
            </div>
          </header>
          {context.degraded ? (
            <div className="workspace-standalone shell" id="ws-main" tabIndex={-1}>
              <p className="ws-degraded" role="alert">
                The database is currently unreachable - your workspace is shown in a
                degraded state. Saved data is safe; try again shortly.
              </p>
              <div className="ws-empty">
                <h2>Service degraded</h2>
                <p className="ws-muted">We cannot load your workspace right now. Please try again shortly.</p>
              </div>
            </div>
          ) : (
            <div className="workspace-standalone shell" id="ws-main" tabIndex={-1}>
              {claimAvailable && <V1ClaimCard />}
              <LegalAcceptanceCard />
              <OnboardingForm />
              <p className="onboarding-account-link">
                <Link href="/account">
                  Account settings, privacy and deletion
                </Link>
              </p>
            </div>
          )}
        </>
      )}

      {context.organization && <AssistantWidget />}
    </div>
  );
}
