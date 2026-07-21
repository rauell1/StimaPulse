import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";

export const metadata = {
  title: "Terms of Service | SafariCharge V2",
  description: "Terms of service and legal agreement for SafariCharge engineering platform.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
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
          <Link href="/cookie-policy" className="text-slate-400 hover:text-amber-300 transition-colors">
            Cookie Policy
          </Link>
        </div>
      </nav>

      <article className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 backdrop-blur-md space-y-6">
        <div className="space-y-1">
          <p className="eyebrow text-xs font-mono uppercase tracking-widest text-amber-400">
            ⚖️ Legal Agreement
          </p>
          <h1 className="text-2xl font-bold text-white tracking-tight">Terms of Service</h1>
          <p className="text-xs text-slate-400">Last updated: 21 July 2026</p>
        </div>

        <div className="space-y-4 text-xs text-slate-300 leading-relaxed">
          <h2 className="text-sm font-semibold text-amber-300">1. Services Provided</h2>
          <p>
            SafariCharge V2 provides microgrid analysis tools, EV charging infrastructure estimation, and calculation run auditing for clean energy decisions across Africa.
          </p>

          <h2 className="text-sm font-semibold text-amber-300">2. Deterministic Runs &amp; Engineering Rules</h2>
          <p>
            All calculation runs record explicit inputs and engine versions. Browser-based live previews are for rapid estimation and labeled non-authoritative. Official calculation runs executed via server engines are authoritative.
          </p>

          <h2 className="text-sm font-semibold text-amber-300">3. Privacy &amp; Data Rights</h2>
          <p>
            Personal data, security logs, and consent choices are handled strictly in accordance with our Privacy Policy.
          </p>
        </div>
      </article>
    </main>
  );
}
