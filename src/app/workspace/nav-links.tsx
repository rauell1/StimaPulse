"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const DESTINATIONS = [
  { href: "/workspace", label: "Overview" },
  { href: "/workspace/plan", label: "Plan" },
  { href: "/workspace/simulate", label: "Simulate" },
  { href: "/workspace/projects", label: "Projects" },
  { href: "/workspace/portfolio", label: "Portfolio" },
  { href: "/workspace/water", label: "Water" },
] as const;

export function WorkspaceNavLinks() {
  const pathname = usePathname();
  return (
    <div className="workspace-tabs" role="navigation" aria-label="Destinations">
      {DESTINATIONS.map((d) => {
        const active =
          d.href === "/workspace"
            ? pathname === "/workspace"
            : pathname.startsWith(d.href);
        return (
          <Link
            key={d.href}
            href={d.href}
            aria-current={active ? "page" : undefined}
            className={active ? "active" : undefined}
          >
            {d.label}
          </Link>
        );
      })}
    </div>
  );
}
