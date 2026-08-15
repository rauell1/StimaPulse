import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";

export function SiteNav() {
  return (
    <nav className="site-nav shell" aria-label="Primary navigation">
      <Link className="brand" href="#top" aria-label="SafariCharge home">
        <LogoMark size={28} />
        <span>SafariCharge</span>
        <small>V2.1</small>
      </Link>
      <div className="nav-links">
        <Link href="#use-cases">Who it&apos;s for</Link>
        <Link href="#how-it-works">How it works</Link>
        <Link href="#result">What you get</Link>
        <Link href="#faq">FAQ</Link>
      </div>
      <div className="nav-actions">
        <Link className="nav-sign-in" href="/auth/sign-in">Sign in</Link>
        <Link className="nav-cta" href="#waitlist">Join waitlist <span>→</span></Link>
      </div>
    </nav>
  );
}
