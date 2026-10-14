import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ARTICLES, articleBySlug, formatArticleDate } from "@/features/marketing/articles";
import { markdownText, renderMarkdown } from "@/features/marketing/articles/markdown";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { GUIDES } from "@/features/marketing/guides";
import { pageMetadata } from "@/features/marketing/metadata";
import { shareImagePath } from "@/features/marketing/share-cards";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";

export async function generateMetadata({ params }: PageProps<"/articles/[slug]">): Promise<Metadata> {
  const article = articleBySlug((await params).slug);
  if (!article) return {};
  const base = pageMetadata({ title: article.title, description: article.description, path: `/articles/${article.slug}`, keywords: article.tags });
  return {
    ...base,
    openGraph: { ...base.openGraph, type: "article", publishedTime: article.published, modifiedTime: article.updated ?? article.published, tags: [...article.tags] },
    alternates: { ...base.alternates, types: { "application/rss+xml": "/articles/feed.xml" } },
  };
}

/** A published article: server-rendered body, dates, related reading and BlogPosting structured data. */
export default async function ArticlePage({ params }: PageProps<"/articles/[slug]">) {
  const article = articleBySlug((await params).slug);
  if (!article) notFound();
  const path = `/articles/${article.slug}`;
  const words = markdownText(article.body).split(" ").length;
  // Other articles first, then guides this article links to, up to four cards.
  const reading = [
    ...ARTICLES.filter(other => other.slug !== article.slug).map(other => ({ href: `/articles/${other.slug}`, label: other.title, summary: other.description })),
    ...GUIDES.filter(guide => article.body.includes(`](${guide.path})`)).map(guide => ({ href: guide.path, label: guide.label, summary: guide.summary })),
  ].slice(0, 4);

  return <PublicShell>
    <nav className={`${styles.breadcrumbs} shell`} aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href="/articles">Articles</Link><span aria-hidden="true">/</span><span aria-current="page">{article.title}</span></nav>
    <article className={`${styles.article} shell`}>
      <header>
        <p className="eyebrow"><span /> {article.tags.join(" · ")}</p>
        <h1>{article.title}</h1>
        <p className={styles.articleLede}>{article.description}</p>
        <p className={styles.articleMeta}>
          <time dateTime={article.published}>{formatArticleDate(article.published)}</time>
          {article.updated && <> · Updated <time dateTime={article.updated}>{formatArticleDate(article.updated)}</time></>}
          {` · ${Math.max(1, Math.round(words / 220))} min read · StimaPulse`}
        </p>
      </header>
      <div className={styles.articleBody}>{renderMarkdown(article.body)}</div>
    </article>
    {reading.length > 0 && <section className={`${styles.related} shell`} aria-labelledby="more-heading"><h2 id="more-heading">Keep reading</h2><ul>{reading.map(item => <li key={item.href}><Link href={item.href}><strong>{item.label}</strong><span>{item.summary}</span></Link></li>)}</ul></section>}
    <section className={`${styles.callout} shell`}><div><h2>Plan a real site.</h2><p>Bring a utility bill, load list, fleet schedule or supplier quote. We will turn it into a sized, costed and comparable plan.</p></div><Link className="primary-button" href="/contact">Request an assessment <span aria-hidden="true">→</span></Link></section>
    <JsonLd data={[
      { "@type": "BlogPosting", headline: article.title, description: article.description, url: absoluteUrl(path), mainEntityOfPage: absoluteUrl(path), datePublished: article.published, dateModified: article.updated ?? article.published, wordCount: words, keywords: article.tags.join(", "), inLanguage: "en-KE", image: absoluteUrl(shareImagePath(path) ?? "/og-image.png"), author: { "@type": "Organization", name: "StimaPulse", url: absoluteUrl("/") }, publisher: { "@id": `${absoluteUrl("/").replace(/\/$/, "")}/#organization` } },
      breadcrumbLd([{ name: "Articles", path: "/articles" }, { name: article.title, path }]),
    ]} />
  </PublicShell>;
}
