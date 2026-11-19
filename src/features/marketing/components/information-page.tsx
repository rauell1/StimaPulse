import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { NextStep } from "@/features/marketing/components/next-step";
import { JsonLd, breadcrumbLd, webPageLd } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";

export type InformationSection = {
  kicker: string;
  title: string;
  text: string;
  bullets?: readonly string[];
  href?: string;
  linkLabel?: string;
  /** Anchor id so other pages can link straight to this section. */
  id?: string;
};

export function InformationPage({ eyebrow, title, intro, sections, disclosure, path, seoTitle, description }: {
  eyebrow: string; title: string; intro: string; sections: readonly InformationSection[];
  disclosure?: { title: string; text: string };
  path?: string; seoTitle?: string; description?: string;
}) {
  return <PublicShell>
    <header className={`${styles.pageHero} shell`}><p className="eyebrow"><span /> {eyebrow}</p><h1>{title}</h1><p>{intro}</p></header>
    <section className={`${styles.pageGrid} shell`} aria-label={`${eyebrow} details`}>{sections.map(section => <article key={section.title} id={section.id}><span className={styles.kicker}>{section.kicker}</span><h2>{section.title}</h2><p>{section.text}</p>{section.bullets && <ul>{section.bullets.map(item => <li key={item}>{item}</li>)}</ul>}{section.href && <Link className={styles.inlineLink} href={section.href}>{section.linkLabel ?? "Learn more"} <span aria-hidden="true">→</span></Link>}</article>)}</section>
    {disclosure && <aside className={`${styles.disclosure} shell`}><h2>{disclosure.title}</h2><p>{disclosure.text}</p></aside>}
    <NextStep />
    {path && <JsonLd data={[webPageLd({ title: seoTitle ?? title, description: description ?? intro, path }), breadcrumbLd([{ name: eyebrow, path }])]} />}
  </PublicShell>;
}
