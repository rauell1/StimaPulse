import { expect, test } from "@playwright/test";
import { CONSENT_POLICY_VERSION, CONSENT_STORAGE_KEY } from "../src/features/privacy-consent/receipt";

test("defaults dismiss the banner without granting consent and settings remain available", async ({ page }) => {
  let receipts = 0;
  await page.route("**/api/privacy/consent", async route => {
    if (route.request().method() === "POST") receipts++;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ receipt: null }) });
  });
  await page.goto("/auth/sign-in");
  const banner = page.getByRole("dialog", { name: "We value your privacy" });
  await expect(banner).toBeVisible();
  // Keep pointer and focus outside the banner to exercise inactivity dismissal.
  await page.mouse.move(0, 0);
  await expect(banner).toBeHidden({ timeout: 12000 });
  expect(receipts).toBe(0);
  expect(await page.evaluate(key => localStorage.getItem(key), CONSENT_STORAGE_KEY)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("StimaPulse-cookie-defaults-dismissed"))).toBe(CONSENT_POLICY_VERSION);
  await page.reload();
  await expect(banner).toBeHidden();
  await page.getByRole("button", { name: "Cookie Preferences", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Cookie Preferences/ })).toBeVisible();
  expect(receipts).toBe(0);
});

test("keyboard interaction keeps the cookie banner open", async ({ page }) => {
  await page.goto("/auth/sign-in");
  const banner = page.getByRole("dialog", { name: "We value your privacy" });
  await expect(banner).toBeVisible();
  await page.getByRole("button", { name: "Reject Non-Essential", exact: true }).focus();
  await page.waitForTimeout(8500);
  await expect(banner).toBeVisible();
});
