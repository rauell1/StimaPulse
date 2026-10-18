"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_GROUPS } from "./admin-groups";

/** Admin pages grouped by task, shown above every admin page. */
export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="admin-nav" aria-label="Admin sections">
      <Link className={`admin-nav-hub${pathname === "/workspace/admin" ? " active" : ""}`} href="/workspace/admin" aria-current={pathname === "/workspace/admin" ? "page" : undefined}>Admin hub</Link>
      {ADMIN_GROUPS.map((group) => (
        <div className="admin-nav-group" key={group.id} role="group" aria-labelledby={`admin-nav-${group.id}`}>
          <span id={`admin-nav-${group.id}`}>{group.label}</span>
          <ul>
            {group.links.map((link) => {
              const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return <li key={link.href}><Link href={link.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>{link.title}</Link></li>;
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
