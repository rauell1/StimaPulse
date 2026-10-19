import { analyticsAllowed, CONSENT_STORAGE_KEY, marketingAllowed } from "../receipt";
import { isRetargetingLocation, META_PIXEL_ID } from "./meta-pixel";

/** The visitor actions worth measuring and building advertising audiences from. */
export type Conversion = "contact_request" | "waitlist_signup" | "newsletter_signup" | "calculator_used";

const GOOGLE: Record<Conversion, [event: string, params: Record<string, string>]> = {
  contact_request: ["generate_lead", { lead_source: "contact" }],
  waitlist_signup: ["generate_lead", { lead_source: "waitlist" }],
  newsletter_signup: ["generate_lead", { lead_source: "newsletter" }],
  calculator_used: ["calculator_used", {}],
};

const META: Record<Conversion, [method: "track" | "trackCustom", event: string, params: Record<string, string>]> = {
  contact_request: ["track", "Lead", { content_name: "contact" }],
  waitlist_signup: ["track", "Lead", { content_name: "waitlist" }],
  newsletter_signup: ["trackCustom", "NewsletterSignup", {}],
  calculator_used: ["trackCustom", "CalculatorUsed", {}],
};

/**
 * Records a conversion in Google Analytics (analytics consent) and Meta Pixel
 * (marketing consent, public pages only). Sends the event name only: never
 * form contents, email addresses or calculator inputs.
 */
export function trackConversion(conversion: Conversion): void {
  if (typeof window === "undefined") return;
  let raw: string | null;
  try { raw = localStorage.getItem(CONSENT_STORAGE_KEY); } catch { return; }
  if (analyticsAllowed(raw) && window.gtag) {
    const [event, params] = GOOGLE[conversion];
    window.gtag("event", event, params);
  }
  if (META_PIXEL_ID && marketingAllowed(raw) && window.fbq && isRetargetingLocation(window.location.pathname, window.location.search)) {
    const [method, event, params] = META[conversion];
    window.fbq(method, event, params);
  }
}
