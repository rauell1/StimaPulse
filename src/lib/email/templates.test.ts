import { afterEach, describe, expect, it, vi } from "vitest";
import {
  renderTeamInvitation,
  renderCustomerNotice,
  renderPlanNotification,
  renderAccountDeletion,
  renderConfirmSubscription,
  renderWaitlistConfirm,
  renderWaitlistWelcome,
  renderWelcome,
  renderAccessInvitation,
  renderOrganizationSetup,
  renderQuotationReminder,
  renderAnnouncement,
} from "./templates";
import { brandedSender } from "./sender";
import { publicAppOrigin } from "@/lib/config/public-origin";

afterEach(() => vi.unstubAllEnvs());

describe("email templates", () => {
  it("embeds the logo and keeps footer links on the configured deployment", () => {
    vi.stubEnv("APP_BASE_URL", "https://energy.example/");
    const emails = [
      renderTeamInvitation({ organizationName: "Example", role: "viewer", url: "https://energy.example/team-invitation#private-token" }),
      ...(["plan-renewal","plan-expired","support-request","support-confirmed"] as const).map(kind => renderCustomerNotice({kind,organizationName:"<script>bad</script>",supportId:"disposable-reference",subject:"<unsafe>",expiresAt:"2027-01-01T21:00:00Z",baseUrl:"https://energy.example"})),
      renderAccountDeletion({ confirmUrl: "https://energy.example/account/delete?token=x" }),
      renderConfirmSubscription({ confirmUrl: "https://energy.example/newsletter/confirm?token=x" }),
      renderWaitlistConfirm({ confirmUrl: "https://energy.example/waitlist/confirm?token=x" }),
      renderWaitlistWelcome({}), renderQuotationReminder(),
      renderOrganizationSetup({ signInUrl: "https://energy.example/auth/sign-in?next=%2Fworkspace" }),
      renderAccessInvitation({ signInUrl: "https://energy.example/auth/sign-in" }),
      renderWelcome({ categories: [], unsubscribeUrl: "https://energy.example/u", preferencesUrl: "https://energy.example/p" }),
      renderAnnouncement({ subject: "News", body: "Saved improvements.", baseUrl: "https://energy.example" }),
    ];
    for (const email of emails) {
      expect(email.html).toContain('src="cid:stimapulse-s-logo"');
      expect(email.html).not.toContain('/logo.png');
      expect(email.html).toContain('href="https://energy.example/privacy"');
      expect(email.text).toContain("Privacy: https://energy.example/privacy");
      expect(email.html).not.toContain(">V2<");
      expect(email.html).not.toContain("StimaPulse.app");
    }
  });

  it("escapes announcement content and preserves token query parameters", () => {
    vi.stubEnv("APP_BASE_URL", "https://energy.example");
    const email = renderAnnouncement({ subject: '<img src=x>\r\nUpdate', body: 'First paragraph.\n\n<script>alert("x")</script>',
      baseUrl: "https://energy.example", unsubscribeUrl: "https://energy.example/u?token=x&source=email" });
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.html).toContain('href="https://energy.example/u?token=x&amp;source=email"');
    expect(email.text).toContain('https://energy.example/u?token=x&source=email');
    expect(() => renderAccessInvitation({ signInUrl: "javascript:alert(1)" })).toThrow();
  });

  it("does not imply public registration is closed in private invitation emails", () => {
    const email = renderAccessInvitation({ signInUrl: "https://energy.example/auth/sign-in" });
    expect(email.text).toContain("create your account");
    expect(email.text).not.toContain("public registration is closed");
  });

  it("preserves the verified sender mailbox without legacy display names", () => {
    expect(brandedSender("Old V2 <hello@example.com>")).toBe("StimaPulse <hello@example.com>");
    expect(brandedSender("hello@example.com")).toBe("StimaPulse <hello@example.com>");
    expect(() => brandedSender("hello@example.com\r\nBcc: stranger@example.com")).toThrow();
  });

  it("uses the actual deployment origin when no custom domain is configured", () => {
    vi.stubEnv("APP_BASE_URL", ""); vi.stubEnv("NEXT_PUBLIC_MARKETING_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "energy.vercel.app");
    expect(publicAppOrigin()).toBe("https://energy.vercel.app");
    expect(publicAppOrigin("https://preview.example/newsletter/confirm?token=x")).toBe("https://preview.example");
    vi.stubEnv("APP_BASE_URL", "https://energy.example/path/");
    expect(publicAppOrigin()).toBe("https://energy.example");
  });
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
    expect(email.html).toContain("StimaPulse updates");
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

it("brands and escapes plan requests with a canonical administrator destination", () => {
  vi.stubEnv("APP_BASE_URL", "https://example.test");
  const result = renderPlanNotification({ kind: "upgrade-request", organizationName: '<img src=x onerror=evil>', plan: "pro", requesterEmail: "owner@example.test", baseUrl: "https://example.test" });
  expect(result.html).toContain("cid:stimapulse");
  expect(result.html).toContain("&lt;img");
  expect(result.html).not.toContain("<img src=x");
  expect(result.text).toContain("https://example.test/workspace/admin/plan-requests");
  expect(result.text).toContain("All workspace features are free");
});
it("keeps historical payment data from implying paid access", () => {
  const result = renderPlanNotification({ kind: "plan-confirmed", organizationName: "Rauell Systems", plan: "enterprise", expiresAt: "2026-10-11T21:00:00Z", baseUrl: "https://example.test" });
  expect(result.text).toContain("workspace features are free");
  expect(result.text).toContain("Historical billing records do not affect your access");
  expect(result.text).not.toContain("paid access");
  expect(result.text).toContain("/workspace/subscription");
});
