"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import type { OrganizationRole } from "@/db/schema";
import { LogoMark } from "@/features/brand/logo";
import { CookieSettingsLink } from "@/features/privacy-consent/components/CookieSettingsLink";
import { isDestinationActive, type NavDestination as Destination } from "./nav-active";
import { WATER_PUMPING_AVAILABLE } from "@/features/workspace/systems";

type Icon = "home" | "design" | "projects" | "decisions" | "customers" | "equipment" | "water" | "assistant";
type RailDestination = Destination & { icon?: Icon; action?: "ai" };

const PRIMARY: readonly RailDestination[] = [
  { href: "/workspace", label: "Home", description: "Your next step and recent work", exact: true, icon: "home" },
  { href: "/workspace/studio", label: "New design", description: "Draw the site, see the savings, share a proposal", emphasized: true, icon: "design" },
  { href: "/workspace/projects", label: "Projects", description: "Save, reopen and compare", icon: "projects" },
  { href: "/workspace/decisions", label: "Costs & tools", description: "Finance cases, optimization, fleet and monitoring", icon: "decisions" },
  { href: "/workspace/customers", label: "Customers", description: "Everyone you plan for, with their projects", icon: "customers" },
  {
    href: "/workspace/equipment",
    label: "Equipment",
    description: "Your models, catalog and calculators",
    also: ["/workspace/admin/catalog", "/workspace/microinverters", "/workspace/electricity-prices"],
    icon: "equipment",
  },
  ...(WATER_PUMPING_AVAILABLE ? [{ href: "/workspace/water", label: "Water and pumping", description: "Plan borehole energy demand", icon: "water" as const }] : []),
  { href: "/workspace?ai=true", label: "Ask StimaPulse AI", description: "Questions about your projects", icon: "assistant", action: "ai" },
];

function accountDestinations(role: OrganizationRole, isSuperAdmin: boolean): Destination[] {
  const destinations: Destination[] = [
    { href: "/workspace/account", label: "Account settings", description: "Profile, sessions and privacy" },
    { href: "/workspace/subscription", label: "Workspace usage", description: "Calculation activity and open-source edition" },
    { href: "/workspace/support", label: "Support", description: "Report a problem and track requests" },
  ];
  // Team and organization pages re-check the role on the server; hiding the
  // links only spares other roles destinations that would refuse them.
  if (role === "owner" || role === "admin") {
    destinations.push({ href: "/workspace/team", label: "Your team", description: "Invitations, roles and access" });
    destinations.push({ href: "/workspace/organization", label: "Organization settings", description: "Branding and workspace details" });
  }
  if (isSuperAdmin) {
    destinations.push(
      { href: "/workspace/admin", label: "Admin hub", description: "Platform management", exact: true },
      { href: "/workspace/admin/invites", label: "Invitations", description: "VIP early access and member setup links" },
      { href: "/workspace/admin/plan-requests", label: "Plan & payments", description: "Confirm external payments and tier upgrades" },
    );
  }
  return destinations;
}

function useNavigation(role: OrganizationRole, isSuperAdmin: boolean) {
  const pathname = usePathname();
  const account = accountDestinations(role, isSuperAdmin);
  const isActive = (destination: Destination) => isDestinationActive(destination, pathname);
  const current = [...PRIMARY, ...account].find(isActive);
  return { account, isActive, current, accountActive: account.some(isActive) };
}

const ICON_PATHS: Record<Icon, string> = {
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  design: "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  projects: "M3 6h6l2 2h10v11H3z",
  decisions: "M4 19V5m0 14h16M8 15v-4m4 4V8m4 7v-6",
  customers: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.5a3.3 3.3 0 0 1 0 6.3M18 14.8c1.8.7 3 2.5 3.4 5.2",
  equipment: "M4 7.5 12 3l8 4.5v9L12 21l-8-4.5zM4 7.5l8 4.5 8-4.5M12 12v9",
  water: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
  assistant: "M4 5h16v11H9l-5 4z",
};

function RailIcon({ icon }: { icon: Icon }) {
  return (
    <svg className="workspace-rail-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICON_PATHS[icon]} />
    </svg>
  );
}

function initials(name: string) {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2)).toUpperCase();
}

function DestinationLink({ destination, active, onNavigate }: { destination: RailDestination; active: boolean; onNavigate?: () => void }) {
  if (destination.action === "ai") {
    return (
      <button
        type="button"
        className="workspace-rail-action"
        data-nav={destination.label.toLowerCase().replace(/\s+/g, "-")}
        title={destination.description}
        onClick={() => {
          onNavigate?.();
          window.dispatchEvent(new Event("safari-ai-ask"));
        }}
      >
        {destination.icon && <RailIcon icon={destination.icon} />}
        <span>{destination.label}</span>
      </button>
    );
  }
  return (
    <Link
      href={destination.href}
      className={`${active ? "active" : ""}${destination.emphasized ? " emphasized" : ""}`.trim() || undefined}
      aria-current={active ? "page" : undefined}
      data-nav={destination.label.toLowerCase().replace(/\s+/g, "-")}
      title={destination.description}
      onClick={onNavigate}
    >
      {destination.icon && <RailIcon icon={destination.icon} />}
      <span>{destination.label}</span>
    </Link>
  );
}

/**
 * The desktop workspace rail: brand and organization at the top, the main
 * places, other planning tools folded away, and the person's account,
 * organization and support links under their name at the bottom.
 */
export function WorkspaceRail({
  role,
  isSuperAdmin = false,
  organizationName,
  organizationControl,
  userName,
  userEmail,
  planName = "Open Source",
  signOut,
}: {
  role: OrganizationRole;
  isSuperAdmin?: boolean;
  organizationName: string;
  organizationControl?: ReactNode;
  userName: string;
  userEmail?: string;
  planName?: string;
  signOut: ReactNode;
}) {
  const { account, isActive, accountActive } = useNavigation(role, isSuperAdmin);
  return (
    <aside className="workspace-rail">
      <div className="workspace-rail-head">
        <Link className="workspace-rail-brand" href="/workspace" aria-label="StimaPulse workspace overview">
          <span className="workspace-rail-logo"><LogoMark size={22} stroke="#275D4A" /></span>
          <span><strong>StimaPulse</strong><small>Planning workspace</small></span>
        </Link>
        <div className="workspace-rail-org">{organizationControl ?? <span title="Active organization">{organizationName}</span>}</div>
      </div>

      <nav className="workspace-rail-nav" aria-label="Workspace navigation">
        <ul>
          {PRIMARY.map(destination => <li key={destination.href}><DestinationLink destination={destination} active={isActive(destination)} /></li>)}
        </ul>
      </nav>

      <details className="workspace-rail-account" open={accountActive || undefined}>
        <summary>
          <span className="workspace-rail-avatar" aria-hidden="true">{initials(userName)}</span>
          <span><strong>{userName}</strong><small>{planName}</small></span>
        </summary>
        <nav aria-label="Account and organization">
          {userEmail && userEmail !== userName && <p className="workspace-rail-email">{userEmail}</p>}
          <ul>
            {account.map(destination => <li key={destination.href}><DestinationLink destination={destination} active={isActive(destination)} /></li>)}
            <li><Link href="/">Public website</Link></li>
            <li><CookieSettingsLink /></li>
          </ul>
          {signOut}
        </nav>
      </details>
    </aside>
  );
}

/** Small screens: the same places in one native disclosure menu in the top bar. */
export function WorkspaceMobileMenu({
  role,
  isSuperAdmin = false,
  signOut,
}: {
  role: OrganizationRole;
  isSuperAdmin?: boolean;
  signOut?: ReactNode;
}) {
  const { account, isActive, current } = useNavigation(role, isSuperAdmin);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const close = () => menuRef.current?.removeAttribute("open");
  const groups = [
    { id: "work", label: "Your work", destinations: PRIMARY },
    { id: "account", label: "Account and organization", destinations: account },
  ];
  return (
    <details className="workspace-mobile-menu" ref={menuRef}>
      <summary>
        <span>Menu</span>
        <strong>{current?.label ?? "Workspace"}</strong>
      </summary>
      <nav aria-label="Mobile workspace navigation">
        {groups.map(group => (
          <section className="workspace-nav-group" key={group.id} aria-labelledby={`mobile-workspace-${group.id}-label`}>
            <h2 id={`mobile-workspace-${group.id}-label`}>{group.label}</h2>
            <ul>
              {group.destinations.map(destination => <li key={destination.href}><DestinationLink destination={destination} active={isActive(destination)} onNavigate={close} /></li>)}
            </ul>
          </section>
        ))}
        {signOut && <div className="workspace-mobile-signout">{signOut}</div>}
      </nav>
    </details>
  );
}

/** Where you are, Prosili style: "StimaPulse / Projects". */
export function WorkspaceBreadcrumb({ role, isSuperAdmin = false }: { role: OrganizationRole; isSuperAdmin?: boolean }) {
  const { current } = useNavigation(role, isSuperAdmin);
  return (
    <p className="workspace-crumb">
      <span>StimaPulse</span>
      <strong>{current?.label ?? "Workspace"}</strong>
    </p>
  );
}
