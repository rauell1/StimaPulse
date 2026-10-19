"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_GROUPS } from "./admin-groups";

/**
 * Clean admin navigation header:
 * - Hidden on the Admin Hub homepage (where cards already exist)
 * - On subpages, surfaces the active section tabs and a fast switcher for all other sections.
 */
export function AdminNav() {
  const pathname = usePathname();
  if (pathname === "/workspace/admin") return null;

  const activeGroup = ADMIN_GROUPS.find((group) =>
    group.links.some((link) => pathname === link.href || pathname.startsWith(`${link.href}/`))
  );

  return (
    <nav className="admin-nav" aria-label="Admin sections">
      <div className="admin-nav-main">
        <Link className="admin-nav-hub" href="/workspace/admin">
          <span aria-hidden="true">←</span> <strong>Admin hub</strong>
        </Link>
        {activeGroup && (
          <div className="admin-nav-group active-group" role="group" aria-label={activeGroup.label}>
            <span>
              {activeGroup.label}:
            </span>
            <ul>
              {activeGroup.links.map((link) => {
                const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className={active ? "admin-nav-tab active" : "admin-nav-tab"}
                      aria-current={active ? "page" : undefined}
                    >
                      {link.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <details className="admin-nav-all-details">
        <summary>
          All sections ▾
        </summary>
        <div className="admin-nav-menu">
          {ADMIN_GROUPS.map((group) => (
            <div key={group.id} className="admin-nav-menu-group">
              <span>
                {group.label}
              </span>
              <ul>
                {group.links.map((link) => {
                  const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="admin-nav-menu-link"
                        aria-current={active ? "page" : undefined}
                      >
                        {link.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </nav>
  );
}
