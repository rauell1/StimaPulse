import { describe, expect, it } from "vitest";
import { categoriesToGCMv2 } from "./google-consent-v2";
import { generateTCString, buildTCFState } from "./iab-tcf";
import { PolicyGeneratorEngine, DEFAULT_POLICY_CONFIG } from "./policy-generators";
import { ConsentLoggerEngine } from "./consent-logger";
import { ConsentCategories } from "../types/consent";

describe("Privacy & Cookie Compliance Engine", () => {
  const sampleOptIn: ConsentCategories = {
    necessary: true,
    functional: true,
    analytics: true,
    marketing: true,
    uncategorized: false,
  };

  const sampleOptOut: ConsentCategories = {
    necessary: true,
    functional: false,
    analytics: false,
    marketing: false,
    uncategorized: false,
  };

  it("converts consent categories to Google Consent Mode v2 state correctly", () => {
    const gcmOptIn = categoriesToGCMv2(sampleOptIn);
    expect(gcmOptIn.analytics_storage).toBe("granted");
    expect(gcmOptIn.ad_storage).toBe("granted");
    expect(gcmOptIn.security_storage).toBe("granted");

    const gcmOptOut = categoriesToGCMv2(sampleOptOut);
    expect(gcmOptOut.analytics_storage).toBe("denied");
    expect(gcmOptOut.ad_storage).toBe("denied");
    expect(gcmOptOut.security_storage).toBe("granted");
  });

  it("generates valid IAB TCF 2.3 TC Strings and TCF State", () => {
    const tcString = generateTCString(sampleOptIn);
    expect(tcString).toContain("CPx");
    expect(tcString).toContain("B1111");

    const tcfState = buildTCFState(sampleOptIn, true);
    expect(tcfState.gdprApplies).toBe(true);
    expect(tcfState.purposeConsents[1]).toBe(true);
    expect(tcfState.vendorConsents[1]).toBe(true);
  });

  it("generates Privacy Policy, Cookie Statement, and Terms of Service", () => {
    const generator = new PolicyGeneratorEngine();
    const privacy = generator.generatePrivacyPolicy(DEFAULT_POLICY_CONFIG);
    expect(privacy).toContain("Privacy Policy for SafariCharge V2");
    expect(privacy).toContain("GDPR Article 6");
    expect(privacy).toContain("California Privacy Rights");

    const terms = generator.generateTermsOfService(DEFAULT_POLICY_CONFIG);
    expect(terms).toContain("Terms of Service");
    expect(terms).toContain("SafariCharge V2");

    const cookies = generator.generateCookiePolicy([], DEFAULT_POLICY_CONFIG);
    expect(cookies).toContain("Cookie Statement");
  });

  it("records consent audit logs and formats CSV and JSON exports", () => {
    const record = ConsentLoggerEngine.logConsent(sampleOptIn, "EU", "en", false);
    expect(record.id).toBeDefined();
    expect(record.region).toBe("EU");
    expect(record.categories.analytics).toBe(true);

    const json = ConsentLoggerEngine.exportToJSON([record]);
    expect(json).toContain("EU");

    const csv = ConsentLoggerEngine.exportToCSV([record]);
    expect(csv).toContain("Consent ID,Timestamp,Region");
    expect(csv).toContain("TRUE");
  });
});
