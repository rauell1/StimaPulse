"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { OrgSystems } from "@/features/workspace/queries";

// Always-visible destinations (require no specific system)
const CORE_DESTINATIONS = [
  { href: "/workspace", label: "Overview" },
  { href: "/workspace/projects", label: "Sites" },
] as const;

// Energy destinations — shown when any energy system is enabled
const ENERGY_DESTINATIONS = [
  { href: "/workspace/plan", label: "Plan" },
  { href: "/workspace/simulate", label: "Simulate" },
  { href: "/workspace/portfolio", label: "Portfolio" },
] as const;

// System-gated destinations
const GATED_DESTINATIONS = [
  { href: "/workspace/water", label: "Water", gate: "hasWater" as keyof OrgSystems },
] as const;

export function WorkspaceNavLinks({ systems }: { systems: OrgSystems | null }) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/workspace" ? pathname === "/workspace" : pathname.startsWith(href);

  const linkClass = (href: string) =>
    isActive(href) ? "active" : undefined;

  const destinations = [
    ...CORE_DESTINATIONS,
    ...(systems?.hasEnergy || systems === null ? ENERGY_DESTINATIONS : []),
    ...GATED_DESTINATIONS.filter((d) => systems === null || systems[d.gate]),
  ];

  return (
    <div className="workspace-tabs" role="navigation" aria-label="Destinations">
      {destinations.map((d) => (
        <Link
          key={d.href}
          href={d.href}
          aria-current={isActive(d.href) ? "page" : undefined}
          className={linkClass(d.href)}
        >
          {d.label}
        </Link>
      ))}
    </div>
  );
}
