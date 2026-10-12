"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import type { OrganizationRole } from "@/db/schema";

type Destination = {
  href: string;
  label: string;
  description: string;
  exact?: boolean;
  emphasized?: boolean;
};

const WORK_DESTINATIONS: readonly Destination[] = [
  { href: "/workspace", label: "Home", description: "Your projects and next step", exact: true },
  { href: "/workspace/projects", label: "Projects", description: "Sites, options, and reports" },
  { href: "/workspace/plan", label: "New assessment", description: "Step-by-step project planning", emphasized: true },
  { href: "/workspace/decisions", label: "Manage projects", description: "Quotes, costs, and equipment" },
];

const TOOL_DESTINATIONS: readonly Destination[] = [
  { href: "/workspace/equipment", label: "Equipment setup", description: "Your models and specifications" },
  { href: "/workspace/simulate", label: "Try an idea", description: "Explore changes without saving" },
  { href: "/workspace/water", label: "Water and pumping", description: "Plan borehole energy demand" },
  { href: "/workspace/assistant", label: "StimaPulse AI", description: "Understand saved results" },
];

const CATALOG_DESTINATION: Destination = {
  href: "/workspace/admin/catalog",
  label: "Equipment catalog",
  description: "Manage equipment and prices",
};

export function WorkspaceNavLinks({ role, isSuperAdmin = false }: { role: OrganizationRole, isSuperAdmin?: boolean }) {
  const pathname = usePathname();
  const mobileMenuRef = useRef<HTMLDetailsElement>(null);
  const adminDestinations: Destination[] = [{ href: "/workspace/support", label: "Support", description: "Report a problem and track requests" }, { href: "/workspace/subscription", label: "Plan and usage", description: "Allowance, upgrades and renewal" }];

  // The catalog page re-checks this on the server; hiding the link only
  // spares other roles a destination that would refuse them.
  if (role === "owner" || role === "admin") {
    adminDestinations.push(CATALOG_DESTINATION);
    adminDestinations.push({ href: "/workspace/team", label: "Your team", description: "Invitations, roles and access" });
    adminDestinations.push({
      href: "/workspace/organization",
      label: "Organization settings",
      description: "Manage branding and workspace details",
    });
  }

  const platformDestinations: Destination[] = isSuperAdmin
    ? [{ href: "/workspace/admin", label: "Admin hub", description: "Platform management", exact: true }]
    : [];
  const allDestinations = [...WORK_DESTINATIONS, ...TOOL_DESTINATIONS, ...adminDestinations, ...platformDestinations];

  const isActive = (destination: Destination) =>
    destination.exact
      ? pathname === destination.href
      : pathname === destination.href || pathname.startsWith(`${destination.href}/`);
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
              onClick={mobile ? () => mobileMenuRef.current?.removeAttribute("open") : undefined}
            >
              <span>{destination.label}</span>
              <small>{destination.description}</small>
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
