import {
  EMAIL_CATEGORY_LABELS,
  type EmailCategory,
} from "@/lib/email/categories";

/**
 * Branded email templates for SafariCharge.
 *
 * Voice and look are intentionally centralized here so every message carries a
 * consistent brand: deep-green header, lime accent, plain-spoken engineering
 * tone for African solar/storage/EV planning. When the brand evolves, this file
 * plus docs/EMAIL_BRANDING.md are the two places to update.
 *
 * All markup uses inline styles (email clients strip <style> blocks) and every
 * template ships a plain-text alternative for deliverability and accessibility.
 */

const BRAND = {
  name: "SafariCharge",
  tagline: "Built for African energy decisions",
  ink: "#172a22",
  accent: "#8aa915",
  soft: "#f4f6f0",
  muted: "#5b6b62",
} as const;

export interface BrandedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Permanent account deletion confirmation, valid for one hour. */
export function renderAccountDeletion(input: {
  confirmUrl: string;
}): BrandedEmail {
  const heading = "Confirm account deletion";
  const bodyHtml = `
    <tr><td style="padding-bottom:12px"><strong>This permanently deletes your SafariCharge account and associated application data.</strong></td></tr>
    <tr><td style="padding-bottom:12px">The confirmation link expires in 1 hour. Opening it does not delete anything; you must explicitly confirm on the next page.</td></tr>
    <tr><td style="padding-bottom:14px">If you did not request this, ignore this email and consider changing your password.</td></tr>`;
  const html = layout({
    previewText: "Confirm permanent SafariCharge account deletion",
    heading,
    bodyHtml,
    cta: { label: "Review account deletion", url: input.confirmUrl },
    footerLinks: [],
  });
  const text = `Confirm account deletion\n\nThis permanently deletes your SafariCharge account and associated application data. The confirmation link expires in 1 hour. Opening it does not delete anything; you must explicitly confirm on the next page.\n\n${input.confirmUrl}\n\nIf you did not request this, ignore this email and consider changing your password.${textFooter([])}`;
  return { subject: "Confirm deletion of your SafariCharge account", html, text };
}

interface FooterLink {
  label: string;
  url: string;
}

interface LayoutInput {
  previewText: string;
  heading: string;
  /** Paragraphs and blocks as ready-to-embed HTML strings. */
  bodyHtml: string;
  /** Optional call-to-action button. */
  cta?: { label: string; url: string };
  footerLinks: FooterLink[];
}

function button(label: string, url: string): string {
  return `<a href="${url}" style="display:inline-block;background:${BRAND.accent};color:${BRAND.ink};font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px;font-size:15px">${label}</a>`;
}

function layout(input: LayoutInput): string {
  const cta = input.cta
    ? `<tr><td style="padding:8px 0 4px">${button(input.cta.label, input.cta.url)}</td></tr>`
    : "";
  const footer = input.footerLinks
    .map(
      (link) =>
        `<a href="${link.url}" style="color:${BRAND.muted};text-decoration:underline">${link.label}</a>`,
    )
    .join(" &nbsp;·&nbsp; ");

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:${BRAND.soft};font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${BRAND.ink}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${input.previewText}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.soft};padding:24px 12px">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6ebe2">
      <tr><td style="background:${BRAND.ink};padding:22px 28px">
        <table role="presentation" cellpadding="0" cellspacing="0" style="display:inline-table">
          <tr>
            <td style="vertical-align:middle;padding-right:10px">
              <img src="https://energymonitoringdashboard.vercel.app/logo-transparent.png" width="26" height="26" alt="SafariCharge Logo" style="display:block;border:0" />
            </td>
            <td style="vertical-align:middle">
              <span style="color:#ffffff;font-size:18px;font-weight:800;letter-spacing:.2px">${BRAND.name}</span>
              <span style="color:${BRAND.accent};font-size:12px;font-weight:700;margin-left:6px">V2</span>
            </td>
          </tr>
        </table>
      </td></tr>
      <tr><td style="padding:28px">
        <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;color:${BRAND.ink}">${input.heading}</h1>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.6;color:#28372f">
          ${input.bodyHtml}
          ${cta}
        </table>
      </td></tr>
      <tr><td style="padding:18px 28px;border-top:1px solid #eef1ea;background:#fbfcf9">
        <p style="margin:0 0 8px;font-size:12px;color:${BRAND.muted}">${BRAND.tagline}</p>
        <p style="margin:0;font-size:12px;color:${BRAND.muted}">${footer}</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

function textFooter(links: FooterLink[]): string {
  const rendered = links.map((link) => `${link.label}: ${link.url}`).join("\n");
  return `\n\n--\n${BRAND.name} - ${BRAND.tagline}\n${rendered}`;
}

/** Double opt-in: sent when someone subscribes; confirms they own the inbox. */
export function renderConfirmSubscription(input: {
  confirmUrl: string;
}): BrandedEmail {
  const heading = "Confirm your subscription";
  const bodyHtml = `
    <tr><td style="padding-bottom:14px">Thanks for signing up for ${BRAND.name} emails. Tap the button below to confirm this address and start receiving updates. If you did not request this, you can safely ignore this message - nothing will be sent until you confirm.</td></tr>`;
  const html = layout({
    previewText: "Confirm your SafariCharge subscription",
    heading,
    bodyHtml,
    cta: { label: "Confirm subscription", url: input.confirmUrl },
    footerLinks: [],
  });
  const text = `Confirm your subscription\n\nThanks for signing up for ${BRAND.name} emails. Open this link to confirm this address:\n${input.confirmUrl}\n\nIf you did not request this, ignore this message - nothing is sent until you confirm.${textFooter([])}`;
  return { subject: "Confirm your SafariCharge subscription", html, text };
}

/** Welcome: sent once a subscription is confirmed (or set from the account). */
export function renderWelcome(input: {
  categories: EmailCategory[];
  unsubscribeUrl: string;
  preferencesUrl: string;
}): BrandedEmail {
  const list =
    input.categories.length > 0
      ? input.categories
          .map((category) => EMAIL_CATEGORY_LABELS[category])
          .join(", ")
      : "SafariCharge updates";
  const heading = "You are on the list";
  const bodyHtml = `
    <tr><td style="padding-bottom:12px">Welcome to ${BRAND.name}. You will receive: <strong>${list}</strong>.</td></tr>
    <tr><td style="padding-bottom:14px">We keep it useful and infrequent - real engineering guidance for planning solar, storage, and EV charging across African markets. You can change what you receive or unsubscribe at any time.</td></tr>`;
  const footerLinks: FooterLink[] = [
    { label: "Manage preferences", url: input.preferencesUrl },
    { label: "Unsubscribe", url: input.unsubscribeUrl },
  ];
  const html = layout({
    previewText: "Welcome to SafariCharge emails",
    heading,
    bodyHtml,
    footerLinks,
  });
  const text = `You are on the list\n\nWelcome to ${BRAND.name}. You will receive: ${list}.\n\nWe keep it useful and infrequent - engineering guidance for solar, storage, and EV charging in African markets. Change what you receive or unsubscribe anytime.${textFooter(
    footerLinks,
  )}`;
  return { subject: "Welcome to SafariCharge", html, text };
}

/** Double opt-in: sent when someone joins the early-access waitlist. */
export function renderWaitlistConfirm(input: {
  confirmUrl: string;
}): BrandedEmail {
  const heading = "Confirm your spot on the waitlist";
  const bodyHtml = `
    <tr><td style="padding-bottom:14px">Thanks for your interest in early access to ${BRAND.name}. Tap the button below to confirm this address and secure your place in line. If you did not request this, you can safely ignore this message - your place is not held until you confirm.</td></tr>`;
  const html = layout({
    previewText: "Confirm your SafariCharge early-access waitlist spot",
    heading,
    bodyHtml,
    cta: { label: "Confirm my spot", url: input.confirmUrl },
    footerLinks: [],
  });
  const text = `Confirm your spot on the waitlist\n\nThanks for your interest in early access to ${BRAND.name}. Open this link to confirm this address and secure your place:\n${input.confirmUrl}\n\nIf you did not request this, ignore this message - your place is not held until you confirm.${textFooter([])}`;
  return { subject: "Confirm your SafariCharge early-access spot", html, text };
}

/** Welcome: sent once a waitlist entry is confirmed. Position is optional. */
export function renderWaitlistWelcome(input: {
  position?: number;
}): BrandedEmail {
  const heading = "You are on the early-access list";
  const place =
    input.position && input.position > 0
      ? ` You are number <strong>${input.position}</strong> in line.`
      : "";
  const placeText =
    input.position && input.position > 0
      ? ` You are number ${input.position} in line.`
      : "";
  const bodyHtml = `
    <tr><td style="padding-bottom:12px">You are confirmed for early access to ${BRAND.name}.${place}</td></tr>
    <tr><td style="padding-bottom:14px">We will email you the moment your access is ready. In the meantime we keep it quiet - no marketing, just the invite when it is your turn.</td></tr>`;
  const html = layout({
    previewText: "You are on the SafariCharge early-access list",
    heading,
    bodyHtml,
    footerLinks: [],
  });
  const text = `You are on the early-access list\n\nYou are confirmed for early access to ${BRAND.name}.${placeText}\n\nWe will email you the moment your access is ready. No marketing in between, just the invite when it is your turn.${textFooter([])}`;
  return { subject: "You are on the SafariCharge early-access list", html, text };
}
