"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/features/brand/logo";

export function SiteNav() {
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const THRESHOLD = 8;

    function onScroll() {
      const y = window.scrollY;
      if (Math.abs(y - lastY.current) < THRESHOLD) return;
      setHidden(y > lastY.current && y > 80);
      lastY.current = y;
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      className={`site-nav shell${hidden ? " site-nav-hidden" : ""}`}
      aria-label="Primary navigation"
    >
      <Link className="brand" href="#top" aria-label="SafariCharge home">
        <LogoMark size={28} />
        <span>SafariCharge</span>
        <small>V2.1</small>
      </Link>
      <div className="nav-links">
        <Link href="#how-it-works">How it works</Link>
        <Link href="#product">What you get</Link>
        <Link href="#use-cases">Who it&apos;s for</Link>
        <Link href="#faq">FAQ</Link>
      </div>
      <div className="nav-actions">
        <Link className="nav-sign-in" href="/auth/sign-in">Sign in</Link>
        <Link className="nav-cta" href="#waitlist">Join waitlist <span>→</span></Link>
      </div>
    </nav>
  );
}
