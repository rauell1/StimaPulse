import { describe, expect, it, vi } from "vitest";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import { GET as getLlmsFullTxt } from "@/app/llms-full.txt/route";
import { buildLlmsFullText } from "./llms-full";
import { ARTICLES } from "./articles";
import { COUNTIES } from "./counties";
import { GUIDES } from "./guides";

vi.stubEnv("APP_BASE_URL", "https://stimapulse.com");

describe("GEO surface (llms.txt and llms-full.txt)", () => {
  it("generates a rich full-text knowledge base for LLMs", () => {
    const full = buildLlmsFullText();
    expect(full.length).toBeGreaterThan(15000);
    expect(full).toContain("# StimaPulse - Institutional Energy Decision Platform");
    expect(full).toContain("https://stimapulse.com/llms.txt");

    // Every county is present
    expect(COUNTIES).toHaveLength(47);
    for (const county of COUNTIES) {
      expect(full, `Missing county ${county.name}`).toContain(county.name);
    }

    // Every guide is present
    for (const guide of GUIDES) {
      expect(full, `Missing guide ${guide.label}`).toContain(guide.label);
    }

    // Every article is present with body
    for (const article of ARTICLES) {
      expect(full, `Missing article ${article.title}`).toContain(article.title);
      expect(full).toContain(`/articles/${article.slug}`);
    }

    // Mathematical formulas and engineering standards are documented
    expect(full).toContain("P_pv (kWp)");
    expect(full).toContain("E_nameplate (kWh)");
    expect(full).toContain("Total Dynamic Head");
    expect(full).toContain("Hazen-Williams");

    // No prohibited em or en dashes in generated text
    expect(/[\u2013\u2014]/.test(full)).toBe(false);
  });

  it("serves /llms.txt with link to llms-full.txt and all articles", async () => {
    const res = getLlmsTxt();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");

    const body = await res.text();
    expect(body).toContain("[llms-full.txt](https://stimapulse.com/llms-full.txt)");
    expect(body).toContain("https://stimapulse.com/tools/solar-calculator");
    expect(body).toContain("https://stimapulse.com/solar-water-pumping");

    for (const article of ARTICLES) {
      expect(body, `Missing article ${article.slug}`).toContain(`https://stimapulse.com/articles/${article.slug}`);
    }

    expect(/[\u2013\u2014]/.test(body)).toBe(false);
  });

  it("serves /llms-full.txt with content matching builder", async () => {
    const res = getLlmsFullTxt();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");

    const body = await res.text();
    expect(body.length).toBeGreaterThan(15000);
    expect(body).toContain("# StimaPulse - Institutional Energy Decision Platform");
    expect(/[\u2013\u2014]/.test(body)).toBe(false);
  });
});
