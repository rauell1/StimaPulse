import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { solarResourceFor } from "@/domain/solar-resource";
import { COUNTIES, countySolarSummary, nearbyCounties } from "./counties";
import { GUIDES } from "./guides";
import { pageMetadata } from "./metadata";
import { shareCardFor, shareCardPaths, shareImagePath } from "./share-cards";
import { breadcrumbLd, faqLd, organizationLd, videoLd, webPageLd, websiteLd } from "./structured-data";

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

  it("lists every county page in the sitemap with unique slugs and Kenyan coordinates", () => {
    const urls = sitemap().map(entry => entry.url);
    expect(COUNTIES).toHaveLength(47);
    expect(new Set(COUNTIES.map(county => county.slug)).size).toBe(47);
    for (const county of COUNTIES) {
      expect(urls).toContain(`https://stimapulse.com/solar/${county.slug}`);
      expect(county.slug).toMatch(/^[a-z-]+$/);
      // Kenya lies between about 5°S and 5.5°N, 33.9°E and 42°E.
      expect(county.lat).toBeGreaterThan(-5);
      expect(county.lat).toBeLessThan(5.5);
      expect(county.lng).toBeGreaterThan(33.9);
      expect(county.lng).toBeLessThan(42);
    }
    expect(nearbyCounties(COUNTIES.find(county => county.slug === "kisumu")!).map(county => county.slug)).not.toContain("kisumu");
  });

  it("uses the county's own resource when available and flags the national fallback", () => {
    const national = solarResourceFor("KE");
    const local = { monthlyPeakSunHours: [6, 6, 6, 6, 6, 5, 4, 5, 6, 6, 6, 6], monthlyAmbientTempC: Array(12).fill(28) };
    const summary = countySolarSummary(local, national, 5);
    expect(summary).toMatchObject({ countyData: true, best: 0, worst: 6 });
    expect(summary.annual).toBeCloseTo(68 / 12);
    expect(summary.yearly).toBeCloseTo(summary.output.reduce((a, b) => a + b, 0));
    expect(summary.output[6]).toBeCloseTo(5 * 4 * 0.78 * 31);
    const fallback = countySolarSummary(null, national, 5);
    expect(fallback.countyData).toBe(false);
    expect(fallback.monthly).toEqual(national.monthlyPeakSunHours);
  });

  it("gives public pages their own share image and keeps the default elsewhere", () => {
    const urls = sitemap().map(entry => new URL(entry.url).pathname.replace(/^$/, "/"));
    for (const path of shareCardPaths()) {
      expect(urls, path).toContain(path);
      expect(shareCardFor(path)?.title.length, path).toBeLessThanOrEqual(90);
    }
    expect(shareImagePath("/")).toBe("/og");
    expect(shareImagePath("/solar/turkana")).toBe("/og/solar/turkana");
    expect(shareImagePath("/solar/atlantis")).toBeNull();
    expect(shareImagePath("/privacy")).toBeNull();
    const og = pageMetadata({ title: "EV", description: "D", path: "/ev-charging" }).openGraph;
    expect(og?.images).toEqual([expect.objectContaining({ url: "/og/ev-charging", width: 1200, height: 630 })]);
    expect(pageMetadata({ title: "Terms", description: "D", path: "/terms" }).openGraph?.images).toEqual([expect.objectContaining({ url: "/og-image.png" })]);
  });

  it("keeps signed-in areas out of the sitemap and robots", () => {
    const urls = sitemap().map(entry => entry.url);
    expect(urls).toContain("https://stimapulse.com/llms.txt");
    expect(urls).toContain("https://stimapulse.com/llms-full.txt");
    expect(sitemap().some(entry => /\/(workspace|auth|api|account)\b/.test(entry.url))).toBe(false);
    const rules = [robots().rules].flat()[0];
    expect(rules?.allow).toContain("/llms.txt");
    expect(rules?.allow).toContain("/llms-full.txt");
    expect(rules?.disallow).toEqual(expect.arrayContaining(["/workspace/", "/auth/", "/api/"]));
    expect(robots().sitemap).toBe("https://stimapulse.com/sitemap.xml");
  });

  it("builds absolute, linked structured data", () => {
    expect(organizationLd()).toMatchObject({ "@type": "Organization", url: "https://stimapulse.com", alternateName: "Stima Pulse" });
    expect(websiteLd()).toMatchObject({ "@type": "WebSite", name: "StimaPulse", alternateName: ["Stima Pulse", "stimapulse.com"], url: "https://stimapulse.com" });
    expect(breadcrumbLd([{ name: "Guides", path: "/guides" }])).toMatchObject({ itemListElement: [{ position: 1, item: "https://stimapulse.com/" }, { position: 2, item: "https://stimapulse.com/guides" }] });
    expect(faqLd([{ question: "Q?", answer: "A." }])).toMatchObject({ "@type": "FAQPage", mainEntity: [{ name: "Q?", acceptedAnswer: { text: "A." } }] });
    expect(webPageLd({ title: "T", description: "D", path: "/solar-sizing" })).toMatchObject({ url: "https://stimapulse.com/solar-sizing" });
    expect(videoLd({ name: "Film", description: "Desc", contentPath: "/visuals/video/stimapulse-film.mp4", thumbnailPath: "/visuals/video/stimapulse-film-poster.jpg", uploadDate: "2026-10-27", duration: "PT37S" })).toMatchObject({ "@type": "VideoObject", contentUrl: "https://stimapulse.com/visuals/video/stimapulse-film.mp4", duration: "PT37S" });
  });
});
