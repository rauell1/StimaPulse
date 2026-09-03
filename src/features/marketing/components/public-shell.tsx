import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/features/brand/logo";
import { SiteNav } from "@/features/marketing/components/site-nav";

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <main id="main-content"><SiteNav />{children}<footer className="site-footer shell">
      <Link className="brand" href="/" aria-label="SafariCharge home"><LogoMark size={25} /><span>SafariCharge</span></Link>
      <nav aria-label="Footer navigation"><Link href="/solutions">Solutions</Link><Link href="/deliverables">Deliverables</Link><Link href="/methodology">Methodology</Link><Link href="/trust">Trust centre</Link><Link href="/company">Company</Link><Link href="/contact">Contact</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav>
      <p>Decision support for solar, storage, EV charging, and resilient infrastructure across Africa.</p>
    </footer></main>
  );
}
