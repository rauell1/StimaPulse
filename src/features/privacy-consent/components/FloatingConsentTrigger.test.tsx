import { describe, expect, it, vi } from "vitest";

const mockUsePrivacyConsent = vi.fn();

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: <T,>(initial: T) => [initial, () => undefined],
  // Rendered as in the browser after hydration.
  useSyncExternalStore: <T,>(_subscribe: unknown, getSnapshot: () => T) => getSnapshot(),
}));

vi.mock("../context/PrivacyConsentContext", () => ({
  usePrivacyConsent: () => mockUsePrivacyConsent(),
}));

const { FloatingConsentTrigger } = await import("./FloatingConsentTrigger");

describe("FloatingConsentTrigger autohide behavior", () => {
  it("autohides when the user has already chosen their cookie preferences (hasConsented is true)", () => {
    mockUsePrivacyConsent.mockReturnValue({
      openPreferenceCenter: vi.fn(),
      isBannerVisible: false,
      hasConsented: true,
    });

    const rendered = FloatingConsentTrigger();
    expect(rendered).toBeNull();
  });

  it("hides while the primary cookie banner is visible", () => {
    mockUsePrivacyConsent.mockReturnValue({
      openPreferenceCenter: vi.fn(),
      isBannerVisible: true,
      hasConsented: false,
    });

    const rendered = FloatingConsentTrigger();
    expect(rendered).toBeNull();
  });
});
