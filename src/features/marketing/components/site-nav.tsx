import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";

export function SiteNav() {
  return (
    <nav className="site-nav shell" aria-label="Primary navigation">
      <Link className="brand" href="/" aria-label="SafariCharge home">
        <LogoMark size={28} />
        <span>SafariCharge</span>
      </Link>
      <div className="nav-links">
        <Link href="/solutions">Solutions</Link>
        <Link href="/deliverables">Deliverables</Link>
        <Link href="/methodology">Methodology</Link>
        <Link href="/trust">Trust</Link>
        <Link href="/company">Company</Link>
      </div>
      <div className="nav-actions">
        <Link className="nav-sign-in" href="/auth/sign-in">Sign in</Link>
        <Link className="nav-cta" href="/contact">Request an assessment <span>→</span></Link>
      </div>
    </nav>
  );
}
