import { expect, test } from "@playwright/test";

const routes = ["/", "/solutions", "/solutions/schools", "/deliverables", "/how-it-works", "/methodology", "/trust", "/company", "/contact", "/privacy", "/terms", "/cookie-policy", "/auth/sign-in", "/auth/invite", "/team-invitation", "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email", "/api/docs", "/api/redoc", "/newsletter/confirm", "/newsletter/unsubscribe", "/waitlist/confirm"];
for (const width of [320, 375, 768]) {
  test(`public pages and forms fit a ${width}px screen`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 800 });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    for (const route of routes) {
      const response = await page.goto(route);
      expect(response?.status(), route).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      const overflowing = await page.locator("main").evaluateAll(mains => mains.flatMap(main => Array.from(main.querySelectorAll("input,select,textarea,button,h1,h2,p"))).filter(element => {
        const r = element.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.left < -1 || r.right > window.innerWidth + 1);
      }).map(element => ({ tag: element.tagName, text: element.textContent?.slice(0,60) })));
      expect(overflowing, `${route} at ${width}px`).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}
