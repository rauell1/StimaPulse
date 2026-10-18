import type { Metadata } from "next";
import Link from "next/link";
import { ARTICLES, formatArticleDate } from "@/features/marketing/articles";
import { NextStep } from "@/features/marketing/components/next-step";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { pageMetadata } from "@/features/marketing/metadata";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";

const description = "Articles on solar, battery storage, EV charging and KPLC electricity tariffs in Kenya, with the numbers behind each decision.";

export const metadata: Metadata = {
  ...pageMetadata({ title: "Articles: solar, EV charging and electricity tariffs in Kenya", description, path: "/articles", keywords: ["solar Kenya blog", "KPLC tariff news", "EV charging Kenya", "solar energy articles Kenya"] }),
  alternates: { canonical: "/articles", types: { "application/rss+xml": "/articles/feed.xml" } },
};

export default function ArticlesPage() {
  return <PublicShell>
    <nav className={`${styles.breadcrumbs} shell`} aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Articles</span></nav>
    <header className={`${styles.pageHero} shell`}><p className="eyebrow"><span /> Articles</p><h1>Energy decisions, worked through.</h1><p>{description} <a href="/articles/feed.xml">Subscribe by RSS</a>.</p></header>
    <section className={`${styles.articleList} shell`} aria-label="All articles"><ol>{ARTICLES.map(article => <li key={article.slug}>
      <Link href={`/articles/${article.slug}`}>
        <span className={styles.articleMeta}><time dateTime={article.published}>{formatArticleDate(article.published)}</time> · {article.tags.slice(0, 2).join(" · ")}</span>
        <strong>{article.title}</strong>
        <span>{article.description}</span>
      </Link>
    </li>)}</ol></section>
    <NextStep />
    <JsonLd data={[breadcrumbLd([{ name: "Articles", path: "/articles" }]), { "@type": "Blog", name: "StimaPulse articles", url: absoluteUrl("/articles"), description, blogPost: ARTICLES.map(article => ({ "@type": "BlogPosting", headline: article.title, url: absoluteUrl(`/articles/${article.slug}`), datePublished: article.published })) }]} />
  </PublicShell>;
}
