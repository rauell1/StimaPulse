import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { systemAlerts } from "@/db/schema";
import { db } from "@/db";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";

import { logger } from "@/lib/observability/logger";
import { getWorkspaceContext, findOrganizationByDomain } from "@/features/workspace/queries";
import { findClaimableImport } from "@/features/workspace/v1-claim";
import { normalizeEmailForClaim } from "@/features/workspace/claim-email";
import { OnboardingForm } from "@/features/workspace/components/onboarding-form";
import { DomainJoinForm } from "@/features/workspace/components/domain-join-form";
import { V1ClaimCard } from "@/features/workspace/components/v1-claim-card";
import { LogoMark } from "@/features/brand/logo";
import { SignOutButton } from "./sign-out-button";
import { WorkspaceNavLinks } from "./nav-links";
import { isSuperAdmin } from "@/lib/admin";
import { AssistantWidget } from "@/features/assistant/assistant-widget";
import { WorkspaceHelpGuide } from "@/features/help/workspace-help-guide";
import { OrganizationSwitcher } from "@/features/workspace/components/organization-switcher";
import { exitImpersonationAction } from "./admin/directory/actions";

export const dynamic = "force-dynamic";

/**
 * Workspace chrome: session check (defense in depth behind proxy.ts),
 * four-destination navigation, degraded banner, and first-run onboarding
 * when the user has no organization yet.
 */
export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const context = await getWorkspaceContext();
  const { data: session } = await auth.getSession();
  const userEmail = session?.user?.email;

  // System alert banner (guarded because the table may not exist yet)
  let globalAlertMessage: string | null = null;
  try {
    const activeAlert = await db().select().from(systemAlerts).where(eq(systemAlerts.isActive, true)).limit(1);
    globalAlertMessage = activeAlert[0]?.message ?? null;
  } catch {
    // If the system_alerts table doesn't exist yet or DB is unavailable, skip the banner silently.
  }

  // Admin impersonation banner
  let impersonation: { orgId: string; orgName: string } | null = null;
  try {
    const jar = await cookies();
    const raw = jar.get("StimaPulse-admin-impersonating")?.value;
    if (raw) impersonation = JSON.parse(raw);
  } catch { /* ignore */ }

  logger.info("workspace-layout-auth-check", {
    sessionPresent: Boolean(context),
    hasOrg: Boolean(context?.organization),
    isDegraded: Boolean(context?.degraded),
    redirectDestination: context ? undefined : "/auth/sign-in",
  });
  if (!context) redirect("/auth/sign-in");


  // First-run only: offer V1 data claiming before fresh-org creation.
  let claimAvailable = false;
  
  if (!context.organization && !context.degraded) {
    try {
      const { data: session } = await auth.getSession();
      
      if (userEmail && session?.user?.emailVerified === true) {
        
        claimAvailable =
          (await findClaimableImport(normalizeEmailForClaim(userEmail))) !== null;
      }
    } catch {
      claimAvailable = false;
    }
  }

  let domainMatch = null;
  if (!context.organization && !context.degraded && userEmail) {
    const PUBLIC_DOMAINS = new Set([
      "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com",
      "aol.com", "zoho.com", "protonmail.com", "yandex.com", "mail.com"
    ]);
    const domain = userEmail.split("@")[1]?.toLowerCase();
    if (domain && !PUBLIC_DOMAINS.has(domain)) {
      domainMatch = await findOrganizationByDomain(domain);
    }
  }

  return (
    <div className="workspace-page">
      <a href="#ws-main" className="skip-link">Skip to main content</a>

      {/* Admin impersonation banner: purple and prominent */}
      {impersonation && (
        <div style={{ background: "#7c3aed", color: "#fff", textAlign: "center", padding: "0.6rem 1rem", fontWeight: 600, fontSize: "0.875rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "1.5rem" }}>
          <span>🔍 ADMIN VIEW: You are browsing as <strong>{impersonation.orgName}</strong></span>
          <form action={exitImpersonationAction}>
            <button type="submit" style={{ background: "rgba(255,255,255,0.2)", color: "#fff", border: "1px solid rgba(255,255,255,0.5)", padding: "0.2rem 0.8rem", borderRadius: "4px", cursor: "pointer", fontWeight: 700 }}>
              Exit Impersonation
            </button>
          </form>
        </div>
      )}

      {/* System alert banner */}
      {globalAlertMessage && (
        <div style={{ background: "var(--warning)", color: "var(--warning-surface)", textAlign: "center", padding: "0.5rem", fontWeight: 500, fontSize: "0.875rem" }}>
          {globalAlertMessage}
        </div>
      )}

      <header className="workspace-topbar">
        <div className="workspace-nav shell">
          <Link className="brand" href="/workspace" aria-label="StimaPulse workspace overview">
            <LogoMark size={28} />
            <span>StimaPulse</span>
          </Link>
          <div className="workspace-nav-right">
            {context.organization && (
              <>
                <span className="workspace-org" title="Active organization">
                  {context.organization.name}
                </span>
                <OrganizationSwitcher
                  activeId={context.organization.id}
                  organizations={context.organizations}
                />
                <WorkspaceHelpGuide />
              </>
            )}
            <details className="account-menu">
              <summary>Profile</summary>
              <div className="account-menu-panel">
                <Link href="/workspace/account">Account settings</Link>
                <Link href="/">Public website</Link>
                <SignOutButton />
              </div>
            </details>
          </div>
        </div>
      </header>

      {context.degraded && (
        <p className="ws-degraded shell" role="alert">
          The database is currently unreachable - your workspace is shown in a
          degraded state. Saved data is safe; try again shortly.
        </p>
      )}

      {context.organization ? (
        <div className="workspace-frame shell">
          <WorkspaceNavLinks role={context.organization.role} isSuperAdmin={isSuperAdmin(userEmail)} />
          <div className="workspace-main-column">
            <div id="ws-main" tabIndex={-1}>{children}</div>
          </div>
        </div>
      ) : context.degraded ? (
        <div className="workspace-standalone shell" id="ws-main" tabIndex={-1}>
          <div className="ws-empty">
            <h2>Service degraded</h2>
            <p className="ws-muted">We cannot load your workspace right now. Please try again shortly.</p>
          </div>
        </div>
      ) : (
        <div className="workspace-standalone shell" id="ws-main" tabIndex={-1}>
          {claimAvailable && <V1ClaimCard />}
          {domainMatch ? (
            <DomainJoinForm organizationId={domainMatch.id} organizationName={domainMatch.name} />
          ) : (
            <OnboardingForm />
          )}
        </div>
      )}

      {context.organization && <AssistantWidget />}
    </div>
  );
}
