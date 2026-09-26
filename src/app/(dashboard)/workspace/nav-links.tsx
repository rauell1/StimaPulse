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
  { href: "/workspace", label: "Overview", description: "Portfolio and next actions", exact: true },
  { href: "/workspace/projects", label: "Projects", description: "Sites, options, and reports" },
  { href: "/workspace/plan", label: "New assessment", description: "Start a guided project option", emphasized: true },
  { href: "/workspace/decisions", label: "Delivery", description: "Finance, suppliers, and operations" },
];

const TOOL_DESTINATIONS: readonly Destination[] = [
  { href: "/workspace/simulate", label: "Energy simulator", description: "Test technical assumptions" },
  { href: "/workspace/water", label: "Water and pumping", description: "Plan borehole energy demand" },
  { href: "/workspace/assistant", label: "StimaPulse AI", description: "Understand saved results" },
  { href: "/workspace/admin/catalog", label: "Equipment catalog", description: "Govern products and pricing" },
];

export function WorkspaceNavLinks({ role, isSuperAdmin = false }: { role: OrganizationRole, isSuperAdmin?: boolean }) {
  const pathname = usePathname();
  const mobileMenuRef = useRef<HTMLDetailsElement>(null);
  const adminDestinations: Destination[] = [];
  
  if (isSuperAdmin) {
    adminDestinations.push(
      { href: "/workspace/admin/audiences", label: "Audiences", description: "Waitlist and Newsletters" },
      { href: "/workspace/admin/newsletters", label: "Newsletters", description: "Draft and send messages" },
      { href: "/workspace/admin/directory", label: "Directory & Impersonation", description: "Users and Workspaces" },
      { href: "/workspace/admin/alerts", label: "System Alerts", description: "Global broadcast banners" },
      { href: "/workspace/admin/usage", label: "AI & API Usage", description: "Infrastructure tracking" }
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
