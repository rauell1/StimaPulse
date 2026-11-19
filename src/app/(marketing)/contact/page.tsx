import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/features/marketing/metadata";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { ContactForm } from "@/features/marketing/components/contact-form";
import { JsonLd, breadcrumbLd, webPageLd } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Talk to us",
  description: "Ask StimaPulse about solar, backup power or EV charging for your business, workspace access, Pro plans or comparing supplier quotes.",
  path: "/contact",
});

export default function ContactPage() {
  return <PublicShell>
    <header className={`${styles.pageHero} shell`}>
      <p className="eyebrow"><span /> Talk to us</p>
      <h1>Tell us what you are trying to decide.</h1>
      <p>Whether you want workspace access, a Pro plan or help comparing supplier quotes, a few details are enough to start. For a quick answer on your own, the <Link href="/tools/solar-calculator">free calculator</Link> takes about a minute.</p>
    </header>
    <section className={`${styles.callout} ${styles.contactPanel} shell`}>
      <div><h2>What helps us reply</h2><p>Your type of business and location, a recent electricity bill or monthly use, what must keep running in an outage, any generator or solar you already have, and any supplier quotes you have received.</p></div>
      <ContactForm />
    </section>
    <JsonLd
      data={[
        webPageLd({
          title: "Talk to us | StimaPulse",
          description: "Ask StimaPulse about solar, backup power or EV charging for your business, workspace access, Pro plans or comparing supplier quotes.",
          path: "/contact",
        }),
        breadcrumbLd([{ name: "Contact", path: "/contact" }]),
      ]}
    />
  </PublicShell>;
}
