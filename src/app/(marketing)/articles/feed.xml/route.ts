import { ARTICLES } from "@/features/marketing/articles";
import { markdownText } from "@/features/marketing/articles/markdown";
import { publicAppOrigin } from "@/lib/config/public-origin";

const escapeXml = (value: string) => value.replace(/[<>&'"]/g, char => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char]!);

/** RSS 2.0 feed of published articles, for feed readers and news aggregators. */
export function GET() {
  const origin = publicAppOrigin();
  const items = ARTICLES.map(article => {
    const url = `${origin}/articles/${article.slug}`;
    return `    <item>
      <title>${escapeXml(article.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${new Date(`${article.published}T06:00:00Z`).toUTCString()}</pubDate>
      <description>${escapeXml(article.description)}</description>
${article.tags.map(tag => `      <category>${escapeXml(tag)}</category>`).join("\n")}
      <content:encoded>${escapeXml(markdownText(article.body))}</content:encoded>
    </item>`;
  }).join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>StimaPulse articles</title>
    <link>${origin}/articles</link>
    <atom:link href="${origin}/articles/feed.xml" rel="self" type="application/rss+xml" />
    <description>Solar, battery storage, EV charging and electricity tariffs in Kenya and Africa.</description>
    <language>en-KE</language>
${items}
  </channel>
</rss>
`;
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
