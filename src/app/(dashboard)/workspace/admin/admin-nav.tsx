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
    <nav className="admin-nav" aria-label="Admin sections" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "1.5rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <Link className="admin-nav-hub" href="/workspace/admin" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "4px" }}>
          <span>←</span> <strong>Admin hub</strong>
        </Link>
        {activeGroup && (
          <div className="admin-nav-group active-group" role="group" aria-label={activeGroup.label} style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", margin: 0 }}>
              {activeGroup.label}:
            </span>
            <ul style={{ display: "flex", gap: "4px", margin: 0, padding: 0, listStyle: "none", flexWrap: "wrap" }}>
              {activeGroup.links.map((link) => {
                const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className={active ? "active" : undefined}
                      aria-current={active ? "page" : undefined}
                      style={{
                        display: "inline-block",
                        padding: "4px 10px",
                        borderRadius: "6px",
                        fontSize: "0.85rem",
                        fontWeight: active ? 700 : 500,
                        background: active ? "var(--ink, #1a221f)" : "transparent",
                        color: active ? "#ffffff" : "var(--fg)",
                        textDecoration: "none",
                      }}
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

      <details className="admin-nav-all-details" style={{ position: "relative" }}>
        <summary style={{ fontSize: "0.8rem", fontWeight: 600, padding: "5px 11px", borderRadius: "8px", border: "1px solid var(--line)", background: "var(--surface)", cursor: "pointer", listStyle: "none", display: "inline-flex", alignItems: "center", gap: "4px" }}>
          All sections ▾
        </summary>
        <div style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", width: "260px", background: "var(--surface, #ffffff)", border: "1px solid var(--line)", borderRadius: "10px", padding: "12px", boxShadow: "0 8px 24px rgba(0,0,0,0.12)", zIndex: 100, display: "flex", flexDirection: "column", gap: "10px" }}>
          {ADMIN_GROUPS.map((group) => (
            <div key={group.id} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <span style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)" }}>
                {group.label}
              </span>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "2px" }}>
                {group.links.map((link) => {
                  const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        style={{
                          display: "block",
                          padding: "4px 8px",
                          borderRadius: "6px",
                          fontSize: "0.8rem",
                          fontWeight: active ? 700 : 500,
                          background: active ? "var(--soft, #f0f4f2)" : "transparent",
                          color: active ? "var(--moss, #275D4A)" : "var(--fg)",
                          textDecoration: "none",
                        }}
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
