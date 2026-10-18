import Link from "next/link";
import type { ReactNode } from "react";
import { PublicShell } from "@/features/marketing/components/public-shell";
import type { InformationSection } from "@/features/marketing/components/information-page";
import { GUIDES, type GuidePath } from "@/features/marketing/guides";
import { JsonLd, breadcrumbLd, faqLd, webPageLd } from "@/features/marketing/structured-data";
import { NextStep } from "@/features/marketing/components/next-step";
import styles from "@/features/marketing/public.module.css";

export type Faq = { question: string; answer: string };

const CALCULATOR_PATH = "/tools/solar-calculator";
const RELATED_LIMIT = 3;

/** The closest guides for each guide page, most relevant first. */
const RELATED_GUIDES: Partial<Record<GuidePath, readonly GuidePath[]>> = {
  "/tools/solar-calculator": ["/solar-sizing", "/battery-storage", "/kenya-electricity-tariffs"],
  "/solar": ["/solar-sizing", "/tools/solar-calculator", "/commercial-solar"],
  "/solar-sizing": ["/tools/solar-calculator", "/battery-storage", "/solar"],
  "/battery-storage": ["/solar-sizing", "/tools/solar-calculator", "/commercial-solar"],
  "/ev-charging": ["/tools/solar-calculator", "/kenya-electricity-tariffs", "/solar-sizing"],
  "/commercial-solar": ["/kenya-electricity-tariffs", "/battery-storage", "/solar-sizing"],
  "/solar-water-pumping": ["/solar", "/solar-sizing", "/tools/solar-calculator"],
  "/kenya-electricity-tariffs": ["/tools/solar-calculator", "/commercial-solar", "/ev-charging"],
};

/** County pages sit under the county hub, so they point back to it first. */
const COUNTY_RELATED: readonly GuidePath[] = ["/solar", "/tools/solar-calculator", "/solar-sizing"];

/** At most three guides related to `path`, falling back to the guide list order. */
function relatedGuides(path: string) {
  const preferred = RELATED_GUIDES[path as GuidePath] ?? (path.startsWith("/solar/") ? COUNTY_RELATED : []);
  const others = GUIDES.filter(guide => guide.path !== path);
  const ordered = [
    ...preferred.flatMap(target => others.filter(guide => guide.path === target)),
    ...others.filter(guide => !preferred.includes(guide.path)),
  ];
  return ordered.slice(0, RELATED_LIMIT);
}

/**
 * Server-rendered guide for a solar, storage or EV search topic: hero,
 * explanation sections, optional custom content, FAQ, related guides and
 * matching JSON-LD (WebPage, BreadcrumbList, FAQPage).
 * `childrenFirst` renders the custom content straight after the hero, before
 * the explanation sections (the calculator page uses it).
 */
export function GuidePage({ path, eyebrow, title, intro, seoTitle, description, sections, faqs, children, childrenFirst = false, parent = { name: "Guides", path: "/guides" } }: {
  path: string; eyebrow: string; title: string; intro: string; seoTitle: string; description: string;
  sections: readonly InformationSection[]; faqs: readonly Faq[]; children?: ReactNode; childrenFirst?: boolean;
  /** Breadcrumb level between Home and this page. */
  parent?: { name: string; path: string };
}) {
  const related = relatedGuides(path);
  const onCalculator = path === CALCULATOR_PATH;
  return <PublicShell>
    <nav className={`${styles.breadcrumbs} shell`} aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href={parent.path}>{parent.name}</Link><span aria-hidden="true">/</span><span aria-current="page">{eyebrow}</span></nav>
    <header className={`${styles.pageHero} shell`}><p className="eyebrow"><span /> {eyebrow}</p><h1>{title}</h1><p className={styles.heroIntro}>{intro}</p>{!onCalculator && <div className={styles.heroAction}><Link className="primary-button" href={CALCULATOR_PATH}>Try the free calculator <span aria-hidden="true">→</span></Link></div>}</header>
    {childrenFirst && children}
    <section className={`${styles.pageGrid} shell`} aria-label={`${eyebrow} guide`}>{sections.map(section => <article key={section.title}><span className={styles.kicker}>{section.kicker}</span><h2>{section.title}</h2><p>{section.text}</p>{section.bullets && <ul>{section.bullets.map(item => <li key={item}>{item}</li>)}</ul>}{section.href && <Link className={styles.inlineLink} href={section.href}>{section.linkLabel ?? "Learn more"} <span aria-hidden="true">→</span></Link>}</article>)}</section>
    {!childrenFirst && children}
    <section className={`${styles.faq} shell`} aria-labelledby="faq-heading"><h2 id="faq-heading">Frequently asked questions</h2>{faqs.map(faq => <details key={faq.question}><summary>{faq.question}</summary><p>{faq.answer}</p></details>)}</section>
    <section className={`${styles.related} shell`} aria-labelledby="related-heading"><h2 id="related-heading">Related guides</h2><ul>{related.map(guide => <li key={guide.path}><Link href={guide.path}><strong>{guide.label}</strong><span>{guide.summary}</span></Link></li>)}</ul><Link className={styles.inlineLink} href="/guides">All guides <span aria-hidden="true">→</span></Link></section>
    <aside className={`${styles.disclosure} shell`}><h2>Planning support, not a final design</h2><p>StimaPulse produces planning estimates and decision records. A licensed engineer must still verify the site, electrical protection, final equipment and installation design before anything is built.</p></aside>
    <NextStep onCalculator={onCalculator} />
    <JsonLd data={[webPageLd({ title: seoTitle, description, path }), breadcrumbLd([parent, { name: eyebrow, path }]), faqLd(faqs)]} />
  </PublicShell>;
}
