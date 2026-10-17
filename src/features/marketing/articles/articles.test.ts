import { isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import { GET as feed } from "@/app/(marketing)/articles/feed.xml/route";
import nextConfig from "../../../../next.config";
import { ARTICLES } from ".";
import { RETIRED_ARTICLES } from "./retired";
import { markdownText, renderMarkdown, safeHref } from "./markdown";

vi.stubEnv("APP_BASE_URL", "https://stimapulse.com");
// next/link is a client component and cannot load under the react-server test runtime.
vi.mock("next/link", () => ({ default: function Link() { return null; } }));

/** Minimal serializer for the element tree (the test runtime uses React's server build, which has no HTML renderer). Next's Link is shown as <a>. */
function serialize(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node).replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (Array.isArray(node)) return node.map(serialize).join("");
  if (!isValidElement(node)) return "";
  const { children, ...props } = node.props as Record<string, unknown> & { children?: ReactNode };
  const tag = typeof node.type === "string" ? node.type : "a";
  const attrs = Object.entries(props).filter(([, value]) => typeof value === "string").map(([name, value]) => ` ${name}="${value}"`).join("");
  return `<${tag}${attrs}>${serialize(children)}</${tag}>`;
}
const html = (source: string) => serialize(renderMarkdown(source));

describe("articles", () => {
  it("have unique slugs, valid dates and sensible lengths", () => {
    expect(new Set(ARTICLES.map(article => article.slug)).size).toBe(ARTICLES.length);
    for (const article of ARTICLES) {
      expect(article.slug).toMatch(/^[a-z0-9-]+$/);
      for (const date of [article.published, article.updated].filter(Boolean) as string[]) {
        expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(Number.isNaN(Date.parse(date))).toBe(false);
      }
      expect(article.title.length, article.slug).toBeLessThanOrEqual(90);
      expect(article.description.length, article.slug).toBeLessThanOrEqual(220);
    }
    expect([...ARTICLES].map(a => a.published)).toEqual([...ARTICLES].map(a => a.published).sort().reverse());
  });

  it("only link to pages that exist or to https sites", () => {
    const pages = new Set(sitemap().map(entry => new URL(entry.url).pathname || "/"));
    for (const article of ARTICLES) {
      expect(pages, article.slug).toContain(`/articles/${article.slug}`);
      for (const [, href] of article.body.matchAll(/\]\(([^)]+)\)/g)) {
        expect(safeHref(href), `${article.slug}: ${href}`).not.toBeNull();
        if (href.startsWith("/")) expect(pages, `${article.slug}: ${href}`).toContain(href);
      }
    }
  });

  it("redirects retired articles permanently to a published one", async () => {
    const slugs = new Set(ARTICLES.map(article => article.slug));
    const redirects = await nextConfig.redirects!();
    for (const [from, to] of Object.entries(RETIRED_ARTICLES)) {
      expect(slugs, from).not.toContain(from);
      expect(slugs, from).toContain(to);
      expect(redirects).toContainEqual({ source: `/articles/${from}`, destination: `/articles/${to}`, permanent: true });
    }
  });

  it("renders the Markdown subset without passing HTML or unsafe links through", () => {
    const out = html("## Heading\n\nText with **bold** and [a guide](/solar).\n\n- one\n- two\n\n| A | B |\n| --- | --- |\n| x | 1 |\n\n> Note\n\n<script>alert(1)</script> [bad](javascript:alert(1)) [ext](https://epra.go.ke)");
    expect(out).toContain("<h2>Heading</h2>");
    expect(out).toContain("<strong>bold</strong>");
    expect(out).toContain('<a href="/solar">a guide</a>');
    expect(out).toContain("<li>one</li><li>two</li>");
    expect(out).toContain('<th scope="row">x</th><td>1</td>');
    expect(out).toContain("<aside>Note</aside>");
    expect(out).toContain("&lt;script&gt;");
    expect(out).not.toContain("javascript:");
    expect(out).toContain('href="https://epra.go.ke" rel="noopener noreferrer"');
    expect(safeHref("//evil.example")).toBeNull();
    expect(markdownText("## Title\n\n| A | B |\n| --- | --- |\n| x | 1 |")).toBe("Title A B x 1");
    expect(renderMarkdown("Plain").every(node => isValidElement(node))).toBe(true);
  });

  it("publishes an escaped RSS feed of every article", async () => {
    const xml = await feed().text();
    expect(feed().headers.get("content-type")).toContain("application/rss+xml");
    for (const article of ARTICLES) expect(xml).toContain(`<link>https://stimapulse.com/articles/${article.slug}</link>`);
    expect(xml).not.toMatch(/<description>[^<]*&(?!amp;|lt;|gt;|apos;|quot;)/);
  });
});
