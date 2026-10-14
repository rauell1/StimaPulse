"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/features/brand/logo";

/**
 * Primary public navigation.
 *
 * The same destination list drives both the desktop row and the compact
 * disclosure menu used below 1200px. The compact menu is a native
 * `<details>` element so navigation stays reachable without client
 * JavaScript - before this existed the links were simply hidden on tablet
 * and phone, leaving no route to Solutions, Trust, Company, or sign-in.
 */
const destinations = [
  { href: "/solutions", label: "Solutions" },
  { href: "/guides", label: "Guides" },
  { href: "/tools/solar-calculator", label: "Calculator" },
  { href: "/deliverables", label: "What you receive" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/trust", label: "Trust and security" },
  { href: "/company", label: "About" },
] as const;

export function SiteNav() {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className="site-nav shell" aria-label="Primary navigation">
      <Link className="brand" href="/" aria-label="StimaPulse home">
        <LogoMark size={28} />
        <span>StimaPulse</span>
      </Link>
      <div className="nav-links">
        {destinations.map((destination) => (
          <Link
            key={destination.href}
            href={destination.href}
            className={isActive(destination.href) ? "active" : undefined}
            aria-current={isActive(destination.href) ? "page" : undefined}
          >
            {destination.label}
          </Link>
        ))}
      </div>
      <div className="nav-actions">
        <Link className="nav-sign-in" href="/auth/sign-in">Sign in</Link>
        <Link className="nav-cta" href="/contact">
          Request an assessment <span aria-hidden="true">→</span>
        </Link>
        <details className="nav-menu">
          <summary aria-label="Open navigation menu">
            <span className="nav-menu-bars" aria-hidden="true" />
            <span className="nav-menu-text">Menu</span>
          </summary>
          <div className="nav-menu-panel">
            {destinations.map((destination) => (
              <Link
                key={destination.href}
                href={destination.href}
                className={isActive(destination.href) ? "active" : undefined}
                aria-current={isActive(destination.href) ? "page" : undefined}
              >
                {destination.label}
              </Link>
            ))}
            <Link className="nav-menu-contact" href="/contact">Request an assessment</Link>
            <Link className="nav-menu-signin" href="/auth/sign-in">Sign in</Link>
          </div>
        </details>
      </div>
    </nav>
  );
}
