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
  { href: "/workspace/plan", label: "New assessment", description: "Guided steps to a saved recommendation", emphasized: true },
  { href: "/workspace/decisions", label: "Manage projects", description: "Costs, supplier quotes, and equipment" },
];

const TOOL_DESTINATIONS: readonly Destination[] = [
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
  const adminDestinations: Destination[] = [];

  // The catalog page re-checks this on the server; hiding the link only
  // spares other roles a destination that would refuse them.
  if (role === "owner" || role === "admin") {
    adminDestinations.push(CATALOG_DESTINATION);
    adminDestinations.push({
      href: "/workspace/organization",
      label: "Organization settings",
      description: "Manage branding and workspace details",
    });
  }

  if (isSuperAdmin) {
    adminDestinations.push(
      { href: "/workspace/admin", label: "Admin Hub", description: "Platform management", exact: true },
    );
  }
  const allDestinations = [...WORK_DESTINATIONS, ...TOOL_DESTINATIONS, ...adminDestinations];

  const isActive = (destination: Destination) =>
    destination.exact
      ? pathname === destination.href
      : pathname === destination.href || pathname.startsWith(`${destination.href}/`);
  const currentLabel = allDestinations.find(isActive)?.label ?? "Workspace";
  const groups = [
    { label: "Work", destinations: WORK_DESTINATIONS },
    { label: "Tools", destinations: TOOL_DESTINATIONS },
    ...(adminDestinations.length > 0
      ? [{ label: "Administration", destinations: adminDestinations }]
      : []),
  ];

  const navigation = (mobile = false) => groups.map((group) => (
    <section className="workspace-nav-group" key={group.label} aria-labelledby={`${mobile ? "mobile-" : ""}workspace-${group.label.toLowerCase()}-label`}>
      <h2 id={`${mobile ? "mobile-" : ""}workspace-${group.label.toLowerCase()}-label`}>{group.label}</h2>
      {group.label === "Tools" && <p className="field-hint">Optional tools for your project.</p>}
      <details open={group.label !== "Tools" || group.destinations.some(isActive)} className={group.label === "Tools" ? "workspace-tools" : "workspace-main-links"}>
      <summary>{group.label === "Tools" ? "More tools" : group.label}</summary>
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
      </details>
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
