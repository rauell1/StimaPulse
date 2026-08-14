"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
export function WorkspaceNavLinks({ showPortfolio }: { showPortfolio: boolean }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/workspace" ? pathname === "/workspace" : pathname.startsWith(href);
  const linkClass = (href: string) => isActive(href) ? "active" : undefined;
  const destinations = [
    { href: "/workspace", label: "Home" },
    { href: "/workspace/projects", label: "Projects" },
    ...(showPortfolio ? [{ href: "/workspace/portfolio", label: "Portfolio" }] : []),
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
