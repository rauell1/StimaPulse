import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";

export const metadata = {
  title: "Cookie Policy | SafariCharge V2",
  description: "Cookie Policy, tracking disclosure, and tracker inventory for SafariCharge.",
  alternates: { canonical: "/cookie-policy" },
};

export default function CookiePolicyPage() {
  return (
    <main className="legal-page shell min-h-screen py-12 px-4 max-w-4xl mx-auto">
      <nav className="mb-8 flex items-center justify-between">
        <Link className="brand flex items-center gap-2 text-white font-semibold" href="/">
          <LogoMark size={28} />
          <span>SafariCharge</span> <small className="text-amber-400 font-mono text-xs">V2</small>
        </Link>
        <div className="flex items-center gap-4 text-xs">
          <Link href="/privacy" className="text-slate-400 hover:text-amber-300 transition-colors">
            Privacy Policy
          </Link>
          <Link href="/terms" className="text-slate-400 hover:text-amber-300 transition-colors">
            Terms of Service
          </Link>
        </div>
      </nav>

      <article className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 backdrop-blur-md space-y-6">
        <div className="space-y-1">
          <p className="eyebrow text-xs font-mono uppercase tracking-widest text-amber-400">
            🍪 Cookie &amp; Tracker Disclosure
          </p>
          <h1 className="text-2xl font-bold text-white tracking-tight">Cookie Policy</h1>
          <p className="text-xs text-slate-400">Last updated: 21 July 2026</p>
        </div>

        <div className="space-y-4 text-xs text-slate-300 leading-relaxed">
          <p>
            SafariCharge uses essential cookies, local storage items, and analytics scripts to secure user sessions, store microgrid project assumptions, and measure application performance in compliance with GDPR and CCPA.
          </p>

          <h2 className="text-sm font-semibold text-amber-300 pt-2">Cookie Categories</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl space-y-1">
              <h3 className="font-semibold text-slate-200">Strictly Necessary</h3>
              <p className="text-slate-400 text-[11px]">
                Essential for authentication, HttpOnly secure cookies, and security event logging. Cannot be disabled.
              </p>
            </div>
            <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl space-y-1">
              <h3 className="font-semibold text-slate-200">Functional &amp; State</h3>
              <p className="text-slate-400 text-[11px]">
                Stores UI display preferences, active scenario choices, and language settings.
              </p>
            </div>
            <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl space-y-1">
              <h3 className="font-semibold text-slate-200">Analytics &amp; Performance</h3>
              <p className="text-slate-400 text-[11px]">
                Collects aggregated page view telemetry and calculation run speed metrics (loads only after opt-in).
              </p>
            </div>
            <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl space-y-1">
              <h3 className="font-semibold text-slate-200">Marketing &amp; Targeting</h3>
              <p className="text-slate-400 text-[11px]">
                Delivers relevant campaign metrics (disabled by default in GDPR opt-in regions).
              </p>
            </div>
          </div>
        </div>
      </article>
    </main>
  );
}
