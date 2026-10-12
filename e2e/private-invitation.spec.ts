import { LEGAL_DOCUMENTS } from "../src/features/legal/documents";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/legal/documents", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ manifest: { hash: "b".repeat(64), documents: LEGAL_DOCUMENTS, operator: { name: "Example legal operator" } } }) }));
});
test("private account setup keeps its token out of page requests and submits the invited email", async ({ page }) => {
  const token = "a".repeat(64);
  const navigations: string[] = [];
  const errors: string[] = [];
  page.on("request", request => { if (request.isNavigationRequest()) navigations.push(request.url()); });
  page.on("pageerror", error => errors.push(error.message));
  let submitted: Record<string, unknown> | null = null;
  await page.route("**/api/invitations/accept", async route => {
    submitted = route.request().postDataJSON();
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ user: { id: "test-user" } }) });
  });
  await page.goto(`/auth/invite#${token}`);
  await page.getByRole("button", { name: "Reject Non-Essential", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome to StimaPulse." })).toBeVisible();
  await page.getByLabel("Your name").fill("Invited User");
  await page.getByLabel("Email", { exact: true }).fill("invited@example.com");
  await page.getByLabel("Choose a password").fill("test-password-123");
  await expect(page.getByRole("button", { name: "Create my account" })).toBeDisabled();
  await page.getByRole("checkbox", { name: /I agree to/ }).check();
  await page.getByRole("checkbox", { name: /I have read/ }).check();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("heading", { name: "Your account is ready." })).toBeVisible();
  expect(submitted).toEqual({ name: "Invited User", email: "invited@example.com", password: "test-password-123", token, legalAcceptance: { manifestHash: "b".repeat(64), termsAccepted: true, privacyAcknowledged: true } });
  expect(navigations.every(url => !url.includes(token))).toBe(true);
  expect(new URL(page.url()).hash).toBe("");
  await expect(page.getByRole("link", { name: "Continue to my workspace" })).toHaveAttribute("href", "/auth/sign-in?next=%2Fworkspace");
  const sizes = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(sizes.content).toBeLessThanOrEqual(sizes.viewport + 1);
  expect(errors).toEqual([]);
});

test("an invitation page without a token cannot submit account creation", async ({ page }) => {
  let submissions = 0;
  await page.route("**/api/invitations/accept", route => { submissions++; return route.abort(); });
  await page.goto("/auth/invite");
  await page.getByRole("button", { name: "Reject Non-Essential", exact: true }).click();
  await page.getByLabel("Your name").fill("Invited User");
  await page.getByLabel("Email", { exact: true }).fill("invited@example.com");
  await page.getByLabel("Choose a password").fill("test-password-123");
  await expect(page.getByRole("button", { name: "Create my account" })).toBeDisabled();
  await page.getByRole("checkbox", { name: /I agree to/ }).check();
  await page.getByRole("checkbox", { name: /I have read/ }).check();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.locator(".auth-panel .auth-error")).toContainText("private link");
  expect(submissions).toBe(0);
});

test("missing operator documents blocks signup without sending an invitation token", async ({ page }) => {
  let submissions = 0;
  await page.route("**/api/legal/documents", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Operator details are not configured. Contact support." }) }));
  await page.route("**/api/invitations/accept", route => { submissions++; return route.abort(); });
  await page.goto(`/auth/invite#${"a".repeat(64)}`);
  await page.getByRole("button", { name: "Reject Non-Essential", exact: true }).click();
  await page.getByLabel("Your name").fill("Invited User");
  await page.getByLabel("Email", { exact: true }).fill("invited@example.com");
  await page.getByLabel("Choose a password").fill("test-password-123");
  await expect(page.getByText("Operator details are not configured. Contact support.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create my account" })).toBeDisabled();
  expect(submissions).toBe(0);
});

test("changed signup documents refresh unchecked choices without consuming the invitation", async ({ page }) => {
  let loads = 0;
  let submissions = 0;
  await page.route("**/api/legal/documents", route => {
    loads++;
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ manifest: { hash: (loads === 1 ? "b" : "c").repeat(64), documents: LEGAL_DOCUMENTS, operator: { name: "Current operator" } } }) });
  });
  await page.route("**/api/invitations/accept", route => {
    submissions++;
    if (submissions === 1) return route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "Documents changed" }) });
    expect(route.request().postDataJSON().legalAcceptance.manifestHash).toBe("c".repeat(64));
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ user: { id: "new-user" } }) });
  });
  await page.goto(`/auth/invite#${"a".repeat(64)}`);
  await page.getByRole("button", { name: "Reject Non-Essential", exact: true }).click();
  await page.getByLabel("Your name").fill("Invited User");
  await page.getByLabel("Email", { exact: true }).fill("invited@example.com");
  await page.getByLabel("Choose a password").fill("test-password-123");
  await page.getByRole("checkbox", { name: /I agree to/ }).check();
  await page.getByRole("checkbox", { name: /I have read/ }).check();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("checkbox", { name: /I agree to/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /I have read/ })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Create my account" })).toBeDisabled();
  await expect(page.getByLabel("Choose a password")).toHaveValue("test-password-123");
  expect(submissions).toBe(1);
  await page.getByRole("checkbox", { name: /I agree to/ }).check();
  await page.getByRole("checkbox", { name: /I have read/ }).check();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("heading", { name: "Your account is ready." })).toBeVisible();
});
