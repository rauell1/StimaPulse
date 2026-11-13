import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/features/brand/logo";
import { SiteNav } from "@/features/marketing/components/site-nav";
import { GUIDES } from "@/features/marketing/guides";
import { CookieSettingsLink } from "@/features/privacy-consent/components/CookieSettingsLink";

/**
 * Public site chrome.
 *
 * Landmarks are deliberate: the navigation sits in a `banner` header, page
 * content is the single `main`, and the footer is a top-level `contentinfo`.
 * Nesting the nav and footer inside `<main>` (the previous structure) meant
 * assistive technology exposed neither as a landmark.
 */
const siteLinks = [
  { href: "/tools/solar-calculator", label: "Free solar calculator" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/solutions", label: "Solutions by business" },
  { href: "/pricing", label: "Pricing" },
  { href: "/deliverables", label: "What you get" },
  { href: "/methodology", label: "How we calculate" },
  { href: "/trust", label: "Trust and security" },
] as const;

const companyLinks = [
  { href: "/company", label: "About" },
  { href: "/contact", label: "Talk to us" },
  { href: "/solutions/schools", label: "For schools" },
  { href: "/auth/sign-in", label: "Sign in" },
] as const;

const legalLinks = [
  { href: "/privacy", label: "Privacy notice" },
  { href: "/terms", label: "Terms of service" },
  { href: "/cookie-policy", label: "Cookie policy" },
] as const;

/**
 * `tone="calm"` opts a page in to the calm public theme (see `.calm` in
 * globals.css): one legible typeface, neutral paper and ink, and green kept
 * for actions only. The landing page uses it first.
 */
export function PublicShell({ children, tone = "standard" }: { children: ReactNode; tone?: "standard" | "calm" }) {
  const year = new Date().getFullYear();
  return (
    <div className={tone === "calm" ? "public-shell calm" : "public-shell"}>
      <header className="site-header">
        <SiteNav />
      </header>
      <main id="main-content" className="public-main" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <div className="site-footer-inner shell">
          <div className="site-footer-brand">
            <Link className="brand" href="/" aria-label="StimaPulse home">
              <LogoMark size={25} />
              <span>StimaPulse</span>
            </Link>
            <p>
              Clear, simple energy decisions for businesses: solar, backup
              power and EV charging, from the first estimate to the right
              supplier.
            </p>
          </div>
          <nav className="site-footer-nav" aria-label="Footer">
            <div>
              <h2>Platform</h2>
              <ul>
                {siteLinks.map((link) => (
                  <li key={link.href}><Link href={link.href}>{link.label}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <h2>Guides</h2>
              <ul>
                <li><Link href="/guides">All guides</Link></li>
                <li><Link href="/articles">Articles</Link></li>
                {GUIDES.map((guide) => (
                  <li key={guide.path}><Link href={guide.path}>{guide.label}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <h2>Company</h2>
              <ul>
                {companyLinks.map((link) => (
                  <li key={link.href}><Link href={link.href}>{link.label}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <h2>Legal</h2>
              <ul>
                {legalLinks.map((link) => (
                  <li key={link.href}><Link href={link.href}>{link.label}</Link></li>
                ))}
                <li><CookieSettingsLink /></li>
              </ul>
            </div>
          </nav>
          <div className="site-footer-base">
            <p>&copy; {year} StimaPulse. All rights reserved.</p>
            <p>
              StimaPulse provides planning and decision-support software.
              Site surveys, electrical protection studies, stamped designs,
              installation, and commissioning remain the responsibility of
              appropriately licensed professionals.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
