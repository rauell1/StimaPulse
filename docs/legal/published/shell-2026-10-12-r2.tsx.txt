import { LEGAL_DOCUMENTS, type LegalDocumentId } from "./documents";
import { legalOperatorConfiguration } from "./operator";
import { PRIVACY_CONTACT_EMAIL } from "@/lib/constants/app";
import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";

export function LegalPageShell({
  documentId,
  label,
  title,
  description,
  children,
}: Readonly<{
  documentId: LegalDocumentId;
  label: string;
  title: string;
  description: string;
  children: React.ReactNode;
}>) {
  const document = LEGAL_DOCUMENTS[documentId];
  const { operator } = legalOperatorConfiguration(process.env);
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${document.updated}T00:00:00Z`));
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
          <p className="legal-updated">Last updated: {date} | Version: {document.version}</p>
        </header>
        {operator && <section className="legal-content" aria-label="Service operator">
          <h2>Service operator</h2><p>{operator.name}{operator.type === "company" ? ` (company registration ${operator.registrationNumber})` : " (individual operator)"} operates StimaPulse.</p>
          <p>Business correspondence: {operator.address}. Contact: <a href={`mailto:${operator.email}`}>{operator.email}</a>.</p>
        </section>}
        <div className="legal-content">{children}</div>
      </article>

      <footer className="legal-footer">
        <p>Questions about these documents?</p>
        <a href={`mailto:${operator?.email ?? PRIVACY_CONTACT_EMAIL}`}>{operator?.email ?? PRIVACY_CONTACT_EMAIL}</a>
        <Link href="/">Return home</Link>
      </footer>
    </main>
  );
}
