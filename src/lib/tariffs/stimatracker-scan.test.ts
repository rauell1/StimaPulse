import { describe, expect, it } from "vitest";
import { fetchStimaTracker, STIMATRACKER_URL } from "./stimatracker-scan";
import { htmlText, parseStimaTracker } from "./stimatracker-parser";

const html = `<html><body><h1>Kenya Power KPLC electricity tariffs</h1><table><tr><td>Domestic energy KES/kWh 12.14</td></tr></table><p>${"Monthly tariff information. ".repeat(10)}</p></body></html>`;
describe("StimaTracker source fetch", () => {
  it("ignores executable scripts and layout whitespace", () => {
    expect(htmlText(html)).toBe(htmlText(html.replace("</body>", "<script>alert(1)</script></body>")));
    expect(htmlText(html)).not.toContain("<");
  });
  it("rejects challenge and unrelated pages", () => {
    expect(() => parseStimaTracker("Access denied")).toThrow();
    expect(() => parseStimaTracker("Hello ".repeat(100))).toThrow();
  });
  it("fetches only the fixed source without following redirects", async () => {
    const fetcher: typeof fetch = async (url, options) => {
      expect(url).toBe(STIMATRACKER_URL);
      expect(options?.redirect).toBe("manual");
      expect(options?.signal).toBeDefined();
      return new Response(html, { headers: { "Content-Type": "text/html" } });
    };
    expect(await fetchStimaTracker(fetcher)).toBe(html);
  });
  it("fails closed on HTTP errors, redirects, non-HTML and oversized bodies", async () => {
    await expect(fetchStimaTracker(async () => new Response(null, { status: 302, headers: { Location: "https://example.com/" } }))).rejects.toThrow();
    await expect(fetchStimaTracker(async () => new Response("Forbidden", { status: 403 }))).rejects.toThrow();
    await expect(fetchStimaTracker(async () => new Response(html))).rejects.toThrow();
    await expect(fetchStimaTracker(async () => new Response("x".repeat(1_000_001), { headers: { "Content-Type": "text/html" } }))).rejects.toThrow();
  });
});
