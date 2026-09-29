import { PRIVACY_CONTACT_EMAIL } from "@/lib/constants/app";
import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";

export function LegalPageShell({
  label,
  title,
  description,
  children,
}: Readonly<{
  label: string;
  title: string;
  description: string;
  children: React.ReactNode;
}>) {
  return (
    <main className="legal-page shell">
      <nav className="legal-nav" aria-label="Legal pages">
        <Link className="brand" href="/" aria-label="StimaPulse home">
          <LogoMark size={28} />
          <span>StimaPulse</span>
        </Link>
        <div>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/cookie-policy">Cookies</Link>
        </div>
      </nav>

      <article className="legal-document">
        <header>
          <p className="eyebrow"><span /> {label}</p>
          <h1>{title}</h1>
          <p className="legal-summary">{description}</p>
          <p className="legal-updated">Last updated: 1 August 2026</p>
        </header>
        <div className="legal-content">{children}</div>
      </article>

      <footer className="legal-footer">
        <p>Questions about these documents?</p>
        <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`}>{PRIVACY_CONTACT_EMAIL}</a>
        <Link href="/">Return home</Link>
      </footer>
    </main>
  );
}
