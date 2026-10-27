"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import type { OrganizationRole } from "@/db/schema";
import { isDestinationActive, type NavDestination as Destination } from "./nav-active";
import { WATER_PUMPING_AVAILABLE } from "@/features/workspace/systems";

// Quotes and costs is reached from inside each option (project journey,
// proposal toolbar), so it has no sidebar entry of its own.
const WORK_DESTINATIONS: readonly Destination[] = [
  { href: "/workspace", label: "Home", description: "Your next step and recent work", exact: true },
  { href: "/workspace/customers", label: "Customers", description: "Everyone you plan for, with their projects" },
  { href: "/workspace/projects", label: "Projects", description: "Sites, options, and reports", also: ["/workspace/decisions"] },
  { href: "/workspace/quick-sizing", label: "Quick quote", description: "Equipment, price and payback on one screen" },
  { href: "/workspace/plan", label: "Full assessment", description: "Calculated, saved and ready for a proposal", emphasized: true },
];

const TOOL_DESTINATIONS: readonly Destination[] = [
  {
    href: "/workspace/equipment",
    label: "Equipment",
    description: "Your models, catalog and calculators",
    // The catalog and microinverter calculator are tabs of Equipment.
    also: ["/workspace/admin/catalog", "/workspace/microinverters"],
  },
  { href: "/workspace/simulate", label: "Try an idea", description: "Test a change without saving" },
  { href: "/workspace/studio", label: "Simulation Studio", description: "Map, 8,760 h dispatch, SLD and supplier tender" },
  ...(WATER_PUMPING_AVAILABLE ? [{ href: "/workspace/water", label: "Water and pumping", description: "Plan borehole energy demand" }] : []),
  // Opens the StimaPulse AI drawer over Home; never shown as the current page.
  { href: "/workspace?ai=true", label: "Ask StimaPulse AI", description: "Questions about your projects" },
];

export function WorkspaceNavLinks({ role, isSuperAdmin = false }: { role: OrganizationRole, isSuperAdmin?: boolean }) {
  const pathname = usePathname();
  const mobileMenuRef = useRef<HTMLDetailsElement>(null);
  const adminDestinations: Destination[] = [{ href: "/workspace/support", label: "Support", description: "Report a problem and track requests" }, { href: "/workspace/subscription", label: "Plan and usage", description: "Allowance, upgrades and renewal" }];

  // Team and organization pages re-check the role on the server; hiding the
  // links only spares other roles destinations that would refuse them.
  if (role === "owner" || role === "admin") {
    adminDestinations.push({ href: "/workspace/team", label: "Your team", description: "Invitations, roles and access" });
    adminDestinations.push({
      href: "/workspace/organization",
      label: "Organization settings",
      description: "Manage branding and workspace details",
    });
  }

  const platformDestinations: Destination[] = isSuperAdmin
    ? [
        { href: "/workspace/admin", label: "Admin hub", description: "Platform management", exact: true },
        { href: "/workspace/admin/invites", label: "Invitations", description: "VIP early access and member setup links" },
        { href: "/workspace/admin/plan-requests", label: "Plan & payments", description: "Confirm external payments and tier upgrades" },
      ]
    : [];
  const allDestinations = [...WORK_DESTINATIONS, ...TOOL_DESTINATIONS, ...adminDestinations, ...platformDestinations];

  const isActive = (destination: Destination) => isDestinationActive(destination, pathname);
  const currentLabel = allDestinations.find(isActive)?.label ?? "Workspace";
  const groups = [
    { id: "work", label: "Your work", destinations: WORK_DESTINATIONS },
    { id: "tools", label: "Project tools", destinations: TOOL_DESTINATIONS },
    ...(adminDestinations.length > 0
      ? [{ id: "organization", label: "Organization", destinations: adminDestinations }]
      : []),
    ...(platformDestinations.length > 0
      ? [{ id: "platform", label: "Platform", destinations: platformDestinations }]
      : []),
  ];

  const navigation = (mobile = false) => groups.map((group) => (
    <section className="workspace-nav-group" key={group.label} aria-labelledby={`${mobile ? "mobile-" : ""}workspace-${group.id}-label`}>
      <h2 id={`${mobile ? "mobile-" : ""}workspace-${group.id}-label`}>{group.label}</h2>
      <ul>
        {group.destinations.map((destination) => (
          <li key={destination.href}>
            <Link
              href={destination.href}
              className={`${isActive(destination) ? "active" : ""}${destination.emphasized ? " emphasized" : ""}`.trim() || undefined}
              aria-current={isActive(destination) ? "page" : undefined}
              title={destination.description}
              onClick={mobile ? () => mobileMenuRef.current?.removeAttribute("open") : undefined}
            >
              <span>{destination.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ));

  return (
    <>
      <aside className="workspace-sidebar">
        <nav aria-label="Workspace navigation">{navigation()}</nav>
      </aside>
      <details className="workspace-mobile-menu" ref={mobileMenuRef}>
        <summary>
          <span>Navigate workspace</span>
          <strong>{currentLabel}</strong>
        </summary>
        <nav aria-label="Mobile workspace navigation">{navigation(true)}</nav>
      </details>
    </>
  );
}
