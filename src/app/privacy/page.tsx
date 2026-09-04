import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/features/marketing/metadata";
import { LegalPageShell } from "@/features/legal/legal-page-shell";

export const metadata: Metadata = pageMetadata({ title: "Privacy notice", description: "How SafariCharge collects, uses, shares, and protects personal information.", path: "/privacy" });

export default function PrivacyPage() {
  return (
    <LegalPageShell
      label="Your information"
      title="Privacy notice"
      description="This notice explains what information SafariCharge handles, why we need it, and the choices available to you."
    >
      <section>
        <h2>1. Who this notice covers</h2>
        <p>
          This notice applies when you visit SafariCharge, join our waitlist or
          newsletter, create an account, or use our energy-planning workspace.
          SafariCharge is responsible for deciding how information submitted to
          the service is used.
        </p>
      </section>

      <section>
        <h2>2. Information we handle</h2>
        <ul>
          <li><strong>Account information:</strong> name, email address, authentication records, organization membership, and associated corporate domains.</li>
          <li><strong>Project information:</strong> site details, energy assumptions, scenarios, simulation inputs, saved runs, reports, and proposals.</li>
          <li><strong>Procurement information:</strong> supplier bids, RFQ specifications, cryptographic invite tokens, and securely uploaded attachments.</li>
          <li><strong>Messages and subscriptions:</strong> waitlist or newsletter choices, confirmation status, and support correspondence.</li>
          <li><strong>Technical information:</strong> session data, IP address, request details, error reports, and security or rate-limit records.</li>
          <li><strong>Privacy choices:</strong> analytics preferences and related browser-storage records.</li>
        </ul>
        <p>Do not enter confidential personal information into project names, site notes, or assistant prompts unless it is necessary for your work.</p>
      </section>

      <section>
        <h2>3. Why we use it</h2>
        <p>We use this information to provide and secure accounts, group coworkers into workspaces, save and calculate projects, generate reports, manage B2B procurement workflows (like the Supplier Exchange), answer requested assistant questions, send requested emails, prevent abuse, diagnose faults, and improve the service.</p>
        <p>Depending on where you live, our legal basis may be performance of a contract, our legitimate interests in operating a safe and reliable service, compliance with law, or your consent for optional analytics and email communications.</p>
      </section>

      <section>
        <h2>4. Service providers and transfers</h2>
        <p>We use specialist providers to operate SafariCharge, including Neon for database and authentication services, Vercel for hosting, Blob storage and optional analytics, Upstash for background job processing, and Resend for transactional or subscribed email. When you request certain features, relevant inputs may also be sent to NASA POWER for solar-resource data or to configured AI model providers to generate an assistant response.</p>
        <p>These providers may process information outside your country. We select providers and safeguards appropriate to the service and applicable law.</p>
      </section>

      <section>
        <h2>5. Retention and security</h2>
        <p>We keep account and project information while your account is active and for as long as reasonably needed to provide the service, meet legal obligations, resolve disputes, or protect the platform. Waitlist and newsletter records remain until you unsubscribe, withdraw, or the record is no longer needed.</p>
        <p>We use access controls, encrypted connections, secure session cookies, organization-scoped data access, and operational monitoring. No internet service can guarantee absolute security.</p>
      </section>

      <section>
        <h2>6. Your choices and rights</h2>
        <p>Depending on applicable law, you may ask to access, correct, delete, restrict, object to, or receive a copy of your personal information. You may withdraw optional analytics through the privacy controls and unsubscribe from emails using the link in each message.</p>
        <p>Signed-in users can request account deletion from Account settings. Other requests can be sent to <a href="mailto:privacy@safaricharge.com">privacy@safaricharge.com</a>. You may also complain to your local data-protection authority, including Kenya&apos;s Office of the Data Protection Commissioner where applicable.</p>
      </section>

      <section>
        <h2>7. Updates</h2>
        <p>We may update this notice when the service or our legal obligations change. The date above shows the latest revision. See our <Link href="/cookie-policy">Cookie Policy</Link> for browser storage and analytics details.</p>
      </section>
    </LegalPageShell>
  );
}
