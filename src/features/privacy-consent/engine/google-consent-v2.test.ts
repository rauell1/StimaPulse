import { afterEach, expect, it, vi } from "vitest";
import { setDefaultGoogleConsentModeV2, setGoogleAnalyticsDisabled, updateGoogleConsentModeV2 } from "./google-consent-v2";

afterEach(() => vi.unstubAllGlobals());

it("queues consent commands as arguments objects, which gtag.js requires", () => {
  vi.stubGlobal("window", {} as Window);
  setDefaultGoogleConsentModeV2();
  updateGoogleConsentModeV2({ necessary: true, functional: false, analytics: true, marketing: false, uncategorized: false });
  const [first, second] = window.dataLayer as IArguments[];
  expect(Object.prototype.toString.call(first)).toBe("[object Arguments]");
  expect([...first].slice(0, 2)).toEqual(["consent", "default"]);
  expect([...second][2]).toMatchObject({ analytics_storage: "granted", ad_storage: "denied" });
});

it("toggles Google's per-property opt-out flag", () => {
  vi.stubGlobal("window", {} as Window);
  setGoogleAnalyticsDisabled("G-TEST", true);
  expect((window as unknown as Record<string, boolean>)["ga-disable-G-TEST"]).toBe(true);
  setGoogleAnalyticsDisabled("G-TEST", false);
  expect((window as unknown as Record<string, boolean>)["ga-disable-G-TEST"]).toBe(false);
});
