import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";
import { PolicyGeneratorEngine, DEFAULT_POLICY_CONFIG } from "@/features/privacy-consent/engine/policy-generators";

export const metadata = {
  title: "Privacy Policy | SafariCharge V2",
  description: "GDPR and CCPA compliant Privacy Policy and data protection disclosures for SafariCharge.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  const engine = new PolicyGeneratorEngine();
  const policyMarkdown = engine.generatePrivacyPolicy(DEFAULT_POLICY_CONFIG);

  return (
    <main className="legal-page shell min-h-screen py-12 px-4 max-w-4xl mx-auto">
      <nav className="mb-8 flex items-center justify-between">
        <Link className="brand flex items-center gap-2 text-white font-semibold" href="/">
          <LogoMark size={28} />
          <span>SafariCharge</span> <small className="text-amber-400 font-mono text-xs">V2</small>
        </Link>
        <div className="flex items-center gap-4 text-xs">
          <Link href="/cookie-policy" className="text-slate-400 hover:text-amber-300 transition-colors">
            Cookie Policy
          </Link>
          <Link href="/terms" className="text-slate-400 hover:text-amber-300 transition-colors">
            Terms of Service
          </Link>
        </div>
      </nav>

      <article className="prose prose-invert prose-amber max-w-none bg-slate-900/60 border border-slate-800 rounded-2xl p-8 backdrop-blur-md">
        <p className="eyebrow text-xs font-mono uppercase tracking-widest text-amber-400 mb-2">
          🛡️ GDPR &amp; CCPA Privacy Notice
        </p>
        <div className="whitespace-pre-wrap font-sans leading-relaxed text-slate-200 text-sm">
          {policyMarkdown}
        </div>
      </article>
    </main>
  );
}
