import Link from "next/link";
import type { ReactNode } from "react";
import { PublicShell } from "@/features/marketing/components/public-shell";
import type { InformationSection } from "@/features/marketing/components/information-page";
import { GUIDES } from "@/features/marketing/guides";
import { JsonLd, breadcrumbLd, faqLd, webPageLd } from "@/features/marketing/structured-data";
import { NextStep } from "@/features/marketing/components/next-step";
import styles from "@/features/marketing/public.module.css";

export type Faq = { question: string; answer: string };

/**
 * Server-rendered guide for a solar, storage or EV search topic: hero,
 * explanation sections, optional custom content, FAQ, related guides and
 * matching JSON-LD (WebPage, BreadcrumbList, FAQPage).
 */
export function GuidePage({ path, eyebrow, title, intro, seoTitle, description, sections, faqs, children, parent = { name: "Guides", path: "/guides" } }: {
  path: string; eyebrow: string; title: string; intro: string; seoTitle: string; description: string;
  sections: readonly InformationSection[]; faqs: readonly Faq[]; children?: ReactNode;
  /** Breadcrumb level between Home and this page. */
  parent?: { name: string; path: string };
}) {
  const related = GUIDES.filter(guide => guide.path !== path);
  return <PublicShell>
    <nav className={`${styles.breadcrumbs} shell`} aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href={parent.path}>{parent.name}</Link><span aria-hidden="true">/</span><span aria-current="page">{eyebrow}</span></nav>
    <header className={`${styles.pageHero} shell`}><p className="eyebrow"><span /> {eyebrow}</p><h1>{title}</h1><p>{intro}</p></header>
    <section className={`${styles.pageGrid} shell`} aria-label={`${eyebrow} guide`}>{sections.map(section => <article key={section.title}><span className={styles.kicker}>{section.kicker}</span><h2>{section.title}</h2><p>{section.text}</p>{section.bullets && <ul>{section.bullets.map(item => <li key={item}>{item}</li>)}</ul>}{section.href && <Link className={styles.inlineLink} href={section.href}>{section.linkLabel ?? "Learn more"} <span aria-hidden="true">→</span></Link>}</article>)}</section>
    {children}
    <section className={`${styles.faq} shell`} aria-labelledby="faq-heading"><h2 id="faq-heading">Frequently asked questions</h2>{faqs.map(faq => <details key={faq.question}><summary>{faq.question}</summary><p>{faq.answer}</p></details>)}</section>
    <section className={`${styles.related} shell`} aria-labelledby="related-heading"><h2 id="related-heading">Related guides</h2><ul>{related.map(guide => <li key={guide.path}><Link href={guide.path}><strong>{guide.label}</strong><span>{guide.summary}</span></Link></li>)}</ul></section>
    <aside className={`${styles.disclosure} shell`}><h2>Planning support, not a final design</h2><p>StimaPulse produces planning estimates and decision records. A licensed engineer must still verify the site, electrical protection, final equipment and installation design before anything is built.</p></aside>
    <NextStep onCalculator={path === "/tools/solar-calculator"} />
    <JsonLd data={[webPageLd({ title: seoTitle, description, path }), breadcrumbLd([parent, { name: eyebrow, path }]), faqLd(faqs)]} />
  </PublicShell>;
}
