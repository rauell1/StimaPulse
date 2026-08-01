import { describe, expect, it } from "vitest";
import {
  renderAccountDeletion,
  renderConfirmSubscription,
  renderWaitlistConfirm,
  renderWaitlistWelcome,
  renderWelcome,
} from "./templates";

describe("email templates", () => {
  it("renders a confirmation email carrying the confirm link", () => {
    const url = "https://app.example/newsletter/confirm?token=abc";
    const email = renderConfirmSubscription({ confirmUrl: url });
    expect(email.subject).toMatch(/confirm/i);
    expect(email.html).toContain(url);
    expect(email.text).toContain(url);
    // Plain-text alternative must exist and not contain markup.
    expect(email.text.length).toBeGreaterThan(20);
    expect(email.text).not.toContain("<");
  });

  it("renders a welcome email with categories and footer links", () => {
    const email = renderWelcome({
      categories: ["product_updates", "newsletter"],
      unsubscribeUrl: "https://app.example/newsletter/unsubscribe?token=u",
      preferencesUrl: "https://app.example/workspace/account",
    });
    expect(email.subject).toMatch(/welcome/i);
    expect(email.html).toContain("Product updates");
    expect(email.html).toContain("Newsletter roundup");
    expect(email.html).toContain(
      "https://app.example/newsletter/unsubscribe?token=u",
    );
    expect(email.html).toContain("https://app.example/workspace/account");
    expect(email.text).toContain("Unsubscribe:");
  });

  it("falls back to a generic label when no categories are chosen", () => {
    const email = renderWelcome({
      categories: [],
      unsubscribeUrl: "https://app.example/u",
      preferencesUrl: "https://app.example/p",
    });
    expect(email.html).toContain("SafariCharge updates");
  });

  it("renders the permanent account deletion warning", () => {
    const url = "https://app.example/account/delete?token=delete-token";
    const email = renderAccountDeletion({ confirmUrl: url });
    expect(email.html).toContain(url);
    expect(email.text).toContain(url);
    expect(email.text).toMatch(/permanently deletes/i);
    expect(email.text).toMatch(/expires in 1 hour/i);
    expect(email.text).toMatch(/changing your password/i);
  });

  it("renders a waitlist confirmation carrying the confirm link", () => {
    const url = "https://app.example/waitlist/confirm?token=w";
    const email = renderWaitlistConfirm({ confirmUrl: url });
    expect(email.subject).toMatch(/early.access/i);
    expect(email.html).toContain(url);
    expect(email.text).toContain(url);
    expect(email.text).not.toContain("<");
  });

  it("renders a waitlist welcome with the position when known", () => {
    const email = renderWaitlistWelcome({ position: 42 });
    expect(email.html).toContain("42");
    expect(email.text).toContain("number 42");
  });

  it("renders a waitlist welcome without a position", () => {
    const email = renderWaitlistWelcome({});
    expect(email.html).not.toMatch(/number <strong>/);
    expect(email.subject).toMatch(/early.access/i);
  });
});
