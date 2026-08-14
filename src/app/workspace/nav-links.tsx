"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { OrgSystems } from "@/features/workspace/queries";

const CORE_DESTINATIONS = [
  { href: "/workspace", label: "Overview" },
  { href: "/workspace/projects", label: "Sites" },
  { href: "/workspace/decisions", label: "Decisions" },
] as const;

// Energy destinations are shown when any energy system is enabled.
const ENERGY_DESTINATIONS = [
  { href: "/workspace/plan", label: "Plan" },
  { href: "/workspace/simulate", label: "Simulate" },
  { href: "/workspace/portfolio", label: "Portfolio" },
] as const;

const GATED_DESTINATIONS = [
  { href: "/workspace/water", label: "Water", gate: "hasWater" as keyof OrgSystems },
] as const;

export function WorkspaceNavLinks({ systems }: { systems: OrgSystems | null }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/workspace" ? pathname === "/workspace" : pathname.startsWith(href);
  const linkClass = (href: string) => isActive(href) ? "active" : undefined;
  const destinations = [
    ...CORE_DESTINATIONS,
    ...(systems?.hasEnergy || systems === null ? ENERGY_DESTINATIONS : []),
    ...GATED_DESTINATIONS.filter((destination) => systems === null || systems[destination.gate]),
  ];

  return (
    <div className="workspace-tabs" role="navigation" aria-label="Destinations">
      {destinations.map((destination) => (
        <Link
          key={destination.href}
          href={destination.href}
          aria-current={isActive(destination.href) ? "page" : undefined}
          className={linkClass(destination.href)}
        >
          {destination.label}
        </Link>
      ))}
    </div>
  );
}
