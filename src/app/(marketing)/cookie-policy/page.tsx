import { legalOperatorConfiguration } from "@/features/legal/operator";
import { PRIVACY_CONTACT_EMAIL } from "@/lib/constants/app";
import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/features/marketing/metadata";
import { LegalPageShell } from "@/features/legal/legal-page-shell";

export const metadata: Metadata = pageMetadata({ title: "Cookie policy", description: "How StimaPulse uses cookies, browser storage, and optional analytics.", path: "/cookie-policy" });

export default function CookiePolicyPage() {
  const contact = legalOperatorConfiguration(process.env).operator?.email ?? PRIVACY_CONTACT_EMAIL;
  return (
    <LegalPageShell
      documentId="cookies"
      label="Browser storage"
      title="Cookie policy"
      description="StimaPulse uses a small amount of browser storage to keep accounts secure, remember choices, and, with permission, understand site usage."
    >
      <section><h2>1. What cookies and browser storage are</h2><p>Cookies are small text records saved by a website. StimaPulse also uses local storage and session storage, which let the browser remember information on your device. This policy covers all three.</p></section>
      <section>
        <h2>2. What StimaPulse uses</h2>
        <div className="legal-table-wrap"><table><thead><tr><th>Purpose</th><th>Technology</th><th>What it does</th><th>Choice</th></tr></thead><tbody>
          <tr><td>Authentication and security</td><td>Secure session cookies</td><td>Keeps an existing user signed in and protects account requests.</td><td>Required</td></tr>
          <tr><td>Privacy preferences</td><td>Local storage</td><td>Remembers analytics choices, language, theme, and a local consent history.</td><td>Required to remember your choice</td></tr>
          <tr><td>Simulation continuity</td><td>Session storage</td><td>Temporarily keeps an in-progress simulation in the current browser session.</td><td>Functional</td></tr>
          <tr><td>Site analytics</td><td>Vercel Analytics</td><td>Helps us understand aggregate usage and improve performance.</td><td>Optional; off until accepted</td></tr>
          <tr><td>Site analytics</td><td>Google Analytics 4 cookies (<code>_ga</code>, <code>_ga_*</code>)</td><td>Measures visits and how pages are used, through Google. Loaded only after you accept analytics.</td><td>Optional; off until accepted</td></tr>
        </tbody></table></div>
      </section>
      <section><h2>3. No advertising trackers</h2><p>StimaPulse does not currently use advertising cookies or sell information for targeted advertising. If this changes, we will update this policy and request any consent required before activating them.</p></section>
      <section><h2>4. Managing your choices</h2><p>You can accept or refuse optional analytics from the privacy prompt. Refusing analytics does not prevent you from using the core service. You can also clear StimaPulse cookies and storage through your browser settings, although doing so may sign you out, reset preferences, or remove an in-progress simulation.</p></section>
      <section><h2>5. Updates and contact</h2><p>We update this policy when our browser-storage practices change. For more about personal information, read our <Link href="/privacy">Privacy Notice</Link>. Questions can be sent to <a href={`mailto:${contact}`}>{contact}</a>.</p></section>
    </LegalPageShell>
  );
}
