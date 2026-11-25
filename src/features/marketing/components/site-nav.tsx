"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/features/brand/logo";
import { ThemeToggle } from "@/features/theme/theme-toggle";

const destinations = [
  { href: "/kenya-electricity-tariffs", label: "KPLC Tariffs" },
  { href: "/solar", label: "47 Counties" },
  { href: "/solutions", label: "Solutions" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Open Source" },
] as const;

export function SiteNav() {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className="site-nav shell" aria-label="Primary navigation">
      <Link className="brand" href="/" aria-label="StimaPulse home">
        <LogoMark size={28} />
        <span>StimaPulse</span>
        <span className="brand-oss-badge">OSS</span>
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
        <ThemeToggle />
        <Link className="nav-sign-in" href="/auth/sign-in">Sign in</Link>
        <Link className="nav-cta" href="/tools/solar-calculator">
          Free calculator <span aria-hidden="true">→</span>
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
            <Link className="nav-menu-contact" href="/tools/solar-calculator">Free calculator</Link>
            <Link href="/workspace/studio">Launch studio</Link>
            <Link href="/contact">Talk to us</Link>
            <Link className="nav-menu-signin" href="/auth/sign-in">Sign in</Link>
          </div>
        </details>
      </div>
    </nav>
  );
}
