import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import styles from "@/features/marketing/public.module.css";

export type InformationSection = {
  kicker: string;
  title: string;
  text: string;
  bullets?: readonly string[];
  href?: string;
  linkLabel?: string;
};

export function InformationPage({ eyebrow, title, intro, sections, disclosure }: { eyebrow: string; title: string; intro: string; sections: readonly InformationSection[]; disclosure?: { title: string; text: string } }) {
  return <PublicShell>
    <header className={`${styles.pageHero} shell`}><p className="eyebrow"><span /> {eyebrow}</p><h1>{title}</h1><p>{intro}</p></header>
    <section className={`${styles.pageGrid} shell`} aria-label={`${eyebrow} details`}>{sections.map(section => <article key={section.title}><span className={styles.kicker}>{section.kicker}</span><h2>{section.title}</h2><p>{section.text}</p>{section.bullets && <ul>{section.bullets.map(item => <li key={item}>{item}</li>)}</ul>}{section.href && <Link className={styles.inlineLink} href={section.href}>{section.linkLabel ?? "Learn more"} <span aria-hidden="true">→</span></Link>}</article>)}</section>
    {disclosure && <aside className={`${styles.disclosure} shell`}><h2>{disclosure.title}</h2><p>{disclosure.text}</p></aside>}
    <section className={`${styles.callout} shell`}><div><h2>Start with the evidence you already have.</h2><p>Bring a site brief, utility bill, fleet schedule, supplier proposal, or RFQ. SafariCharge helps turn it into a controlled decision process.</p></div><Link className="primary-button" href="/contact">Request an assessment <span>→</span></Link></section>
  </PublicShell>;
}
