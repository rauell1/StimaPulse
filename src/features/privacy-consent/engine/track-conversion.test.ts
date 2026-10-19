import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CONSENT_POLICY_VERSION, CONSENT_STORAGE_KEY } from "../receipt";

const categories = { necessary: true, functional: false, analytics: false, marketing: false, uncategorized: false };

function visit(pathname: string, choice: Partial<typeof categories>, search = "") {
  const gtag = vi.fn(), fbq = vi.fn();
  const storage = new Map([[CONSENT_STORAGE_KEY, JSON.stringify({ policyVersion: CONSENT_POLICY_VERSION, categories: { ...categories, ...choice } })]]);
  vi.stubGlobal("window", { gtag, fbq, location: { pathname, search } });
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null });
  return { gtag, fbq };
}

beforeEach(() => { vi.resetModules(); vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345"); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("sends to each provider only with its own consent", async () => {
  const { trackConversion } = await import("./track-conversion");
  let calls = visit("/contact", { analytics: true });
  trackConversion("contact_request");
  expect(calls.gtag).toHaveBeenCalledWith("event", "generate_lead", { lead_source: "contact" });
  expect(calls.fbq).not.toHaveBeenCalled();

  calls = visit("/contact", { marketing: true });
  trackConversion("contact_request");
  expect(calls.gtag).not.toHaveBeenCalled();
  expect(calls.fbq).toHaveBeenCalledWith("track", "Lead", { content_name: "contact" });
});

it("never sends Meta events from private pages", async () => {
  const { trackConversion } = await import("./track-conversion");
  const calls = visit("/workspace/plan", { analytics: true, marketing: true });
  trackConversion("calculator_used");
  expect(calls.fbq).not.toHaveBeenCalled();
  expect(calls.gtag).toHaveBeenCalledWith("event", "calculator_used", {});
});

it("stays off without a configured pixel ID", async () => {
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
  const { trackConversion } = await import("./track-conversion");
  const calls = visit("/", { marketing: true });
  trackConversion("waitlist_signup");
  expect(calls.fbq).not.toHaveBeenCalled();
});

it("never sends Meta events from a public page whose URL carries a token", async () => {
  const { trackConversion } = await import("./track-conversion");
  const calls = visit("/auth/register", { marketing: true }, "?next=%2Fteam-invitation%3Ftoken%3Dsecret");
  trackConversion("waitlist_signup");
  expect(calls.fbq).not.toHaveBeenCalled();
});
