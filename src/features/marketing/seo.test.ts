import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { GUIDES } from "./guides";
import { breadcrumbLd, faqLd, organizationLd, webPageLd } from "./structured-data";

vi.stubEnv("APP_BASE_URL", "https://stimapulse.com");

describe("public SEO surface", () => {
  it("gives every guide a server-rendered page and a sitemap entry", () => {
    const urls = sitemap().map(entry => entry.url);
    for (const guide of GUIDES) {
      expect(existsSync(path.join(process.cwd(), "src/app/(marketing)", guide.path, "page.tsx")), guide.path).toBe(true);
      expect(urls).toContain(`https://stimapulse.com${guide.path}`);
    }
    expect(urls).toContain("https://stimapulse.com/guides");
  });

  it("keeps signed-in areas out of the sitemap and robots", () => {
    expect(sitemap().some(entry => /\/(workspace|auth|api|account)\b/.test(entry.url))).toBe(false);
    const rules = [robots().rules].flat()[0];
    expect(rules?.disallow).toEqual(expect.arrayContaining(["/workspace/", "/auth/", "/api/"]));
    expect(robots().sitemap).toBe("https://stimapulse.com/sitemap.xml");
  });

  it("builds absolute, linked structured data", () => {
    expect(organizationLd()).toMatchObject({ "@type": "Organization", url: "https://stimapulse.com" });
    expect(breadcrumbLd([{ name: "Guides", path: "/guides" }])).toMatchObject({ itemListElement: [{ position: 1, item: "https://stimapulse.com/" }, { position: 2, item: "https://stimapulse.com/guides" }] });
    expect(faqLd([{ question: "Q?", answer: "A." }])).toMatchObject({ "@type": "FAQPage", mainEntity: [{ name: "Q?", acceptedAnswer: { text: "A." } }] });
    expect(webPageLd({ title: "T", description: "D", path: "/solar-sizing" })).toMatchObject({ url: "https://stimapulse.com/solar-sizing" });
  });
});
