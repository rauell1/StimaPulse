import { expect, test } from "@playwright/test";

test.describe("homepage — public", () => {
  test("estimator widget computes a savings range and updates the CTA", async ({ page }) => {
    await page.goto("/");
    const input = page.getByLabel(/monthly electricity/i);
    await expect(input).toBeVisible();

    // Before entry: CTA reads "Join the waitlist"
    await expect(page.getByRole("link", { name: /join the waitlist/i }).first()).toBeVisible();

    await input.fill("150000");

    // After a valid bill: result paragraph appears
    await expect(page.getByText(/solar system may reduce/i)).toBeVisible();

    // CTA switches to "Get your full estimate"
    await expect(page.getByRole("link", { name: /get your full estimate/i })).toBeVisible();
  });

  test("estimator widget ignores non-numeric input", async ({ page }) => {
    await page.goto("/");
    const input = page.getByLabel(/monthly electricity/i);
    await input.fill("abc");
    await expect(page.getByText(/solar system may reduce/i)).not.toBeVisible();
    await expect(page.getByRole("link", { name: /join the waitlist/i }).first()).toBeVisible();
  });

  test("FAQ accordion opens and closes entries", async ({ page }) => {
    await page.goto("/");
    const faqSection = page.locator("#faq");
    await faqSection.scrollIntoViewIfNeeded();

    const first = faqSection.locator("details").first();
    const summary = first.locator("summary");
    await expect(first).not.toHaveAttribute("open");

    await summary.click();
    await expect(first).toHaveAttribute("open", "");

    await summary.click();
    await expect(first).not.toHaveAttribute("open");
  });

  test("skip link is in the DOM and targets main-content", async ({ page }) => {
    await page.goto("/");
    const skipLink = page.locator(".skip-link").first();
    // The link lives off-screen until focused — verify it exists and has the right target.
    await expect(skipLink).toBeAttached();
    await expect(skipLink).toHaveAttribute("href", "#main-content");
    // Tab to it and confirm keyboard focus lands on the skip link.
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveAttribute("href", "#main-content");
  });

  test("in-page navigation anchors resolve without JS errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/");
    // "See how it works" link
    await page.getByRole("link", { name: /see how it works/i }).click();
    await expect(page).toHaveURL(/#how-it-works/);

    expect(errors).toEqual([]);
  });

  test("waitlist form has labeled email input and submit button", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("#waitlist");
    await section.scrollIntoViewIfNeeded();
    const emailInput = section.getByLabel(/email/i);
    await expect(emailInput).toBeVisible();
    await expect(section.getByRole("button")).toBeVisible();
  });

  test("page has no horizontal overflow on desktop viewport", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });

  test("page has no horizontal overflow on mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });
});
