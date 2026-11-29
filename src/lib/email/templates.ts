import {
  EMAIL_CATEGORY_LABELS,
  type EmailCategory,
} from "@/lib/email/categories";
import { publicAppOrigin } from "@/lib/config/public-origin";
import { EMAIL_LOGO_CONTENT_ID } from "./logo.generated";

/**
 * Branded email templates for StimaPulse.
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
  name: "StimaPulse",
  tagline: "Energy decisions, made clear.",
  ink: "#13241F",
  accent: "#D9F95F",
  soft: "#F5F4ED",
  muted: "#4F5E58",
} as const;

export interface BrandedEmail {
  subject: string;
  html: string;
  text: string;
}

export function renderPlanNotification(input: { kind: "upgrade-request" | "plan-confirmed" | "request-declined"; organizationName: string; plan: string; requesterEmail?: string; expiresAt?: string; baseUrl: string }): BrandedEmail {
  const admin = input.kind === "upgrade-request";
  const heading = admin
    ? "A historical paid-plan request is no longer actionable"
    : input.kind === "request-declined"
      ? "Your historical plan request was closed"
      : "Your StimaPulse workspace access is free";
  const lines = admin
    ? [`${input.organizationName} has a historical paid-plan request.`, `Originally requested by ${input.requesterEmail ?? "an organization administrator"}.`, "All workspace features are free. No payment or administrator action is needed."]
    : input.kind === "request-declined"
      ? [`The historical plan request for ${input.organizationName} was closed. Your workspace remains free with full feature access.`]
      : [`All StimaPulse workspace features are free for ${input.organizationName}.`, "Historical billing records do not affect your access. Your saved projects and results remain available. Open the dashboard to start building."];
  const url = `${publicAppOrigin(input.baseUrl)}${admin ? "/workspace/admin/plan-requests" : "/workspace/subscription"}`;
  return {
    subject: `${admin ? "[Plan request]" : "[Plan update]"} ${input.organizationName}`,
    html: layout({ heading, previewText: heading, baseUrl: input.baseUrl, footerLinks: [], bodyHtml: lines.map(line => `<tr><td style="padding-bottom:14px">${escapeHtml(line)}</td></tr>`).join(""), cta: { label: admin ? "Review request" : "View plan and usage", url } }),
    text: `${heading}\n\n${lines.join("\n\n")}\n\n${url}${textFooter([], input.baseUrl)}`,
  };
}

export function renderOperationsAlert(input: { test?: boolean; recovered: boolean; checkedAt: string; lines: string[]; baseUrl: string }): BrandedEmail {
  const heading = input.test ? "StimaPulse notification test" : input.recovered ? "StimaPulse operations recovered" : "StimaPulse needs attention";
  const lines = input.recovered ? ["The monitored operational checks have returned to normal."] : input.lines;
  const url = `${publicAppOrigin(input.baseUrl)}/workspace/admin/health`;
  return {
    subject: `${input.test ? "[Test]" : input.recovered ? "[Recovered]" : "[Action required]"} StimaPulse operations`,
    html: layout({ heading, previewText: heading, baseUrl: input.baseUrl, footerLinks: [],
      bodyHtml: `<tr><td style="padding-bottom:12px">Checked at ${escapeHtml(input.checkedAt)} (UTC).</td></tr>${lines.map(line => `<tr><td style="padding-bottom:14px">${escapeHtml(line)}</td></tr>`).join("")}`,
      cta: { label: "Open environment health", url } }),
    text: `${heading}\n\nChecked at ${input.checkedAt} (UTC).\n\n${lines.join("\n\n")}\n\n${url}${textFooter([], input.baseUrl)}`,
  };
}

export function renderNewUserSignupAlert(input: { name?: string | null; email: string; signedUpAt: string; baseUrl: string }): BrandedEmail {
  const displayName = input.name?.trim() || "New user";
  const heading = "New StimaPulse user sign-up";
  const url = `${publicAppOrigin(input.baseUrl)}/workspace/admin/analytics`;
  const lines = [
    `Name: ${displayName}`,
    `Email: ${input.email}`,
    `Signed up at: ${input.signedUpAt} (UTC)`,
  ];
  return {
    subject: `[New signup] ${displayName} (${input.email})`,
    html: layout({
      heading,
      previewText: `${displayName} (${input.email}) signed up for StimaPulse.`,
      baseUrl: input.baseUrl,
      footerLinks: [],
      bodyHtml: lines.map(line => `<tr><td style="padding-bottom:10px">${escapeHtml(line)}</td></tr>`).join(""),
      cta: { label: "Open admin analytics", url },
    }),
    text: `${heading}\n\n${lines.join("\n")}\n\n${url}${textFooter([], input.baseUrl)}`,
  };
}

/** Permanent account deletion confirmation, valid for one hour. */
export function renderAccountDeletion(input: {
  confirmUrl: string;
}): BrandedEmail {
  const heading = "Confirm account deletion";
  const bodyHtml = `
    <tr><td style="padding-bottom:12px"><strong>This permanently deletes your StimaPulse account and associated application data.</strong></td></tr>
    <tr><td style="padding-bottom:12px">The confirmation link expires in 1 hour. Opening it does not delete anything; you must explicitly confirm on the next page.</td></tr>
    <tr><td style="padding-bottom:14px">If you did not request this, ignore this email and consider changing your password.</td></tr>`;
  const html = layout({
    previewText: "Confirm permanent StimaPulse account deletion",
    heading,
    bodyHtml,
    cta: { label: "Review account deletion", url: input.confirmUrl },
    footerLinks: [],
  });
  const text = `Confirm account deletion\n\nThis permanently deletes your StimaPulse account and associated application data. The confirmation link expires in 1 hour. Opening it does not delete anything; you must explicitly confirm on the next page.\n\n${input.confirmUrl}\n\nIf you did not request this, ignore this email and consider changing your password.${textFooter([], input.confirmUrl)}`;
  return { subject: "Confirm deletion of your StimaPulse account", html, text };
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
  baseUrl?: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

function webUrl(value: string): string {
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Email links must use an absolute HTTP or HTTPS URL without credentials.");
  }
  return url.toString();
}

function emailOrigin(contextUrl?: string): string {
  return publicAppOrigin(contextUrl);
}

function button(label: string, url: string): string {
  return `<a href="${escapeHtml(webUrl(url))}" style="display:inline-block;background:${BRAND.accent};color:${BRAND.ink};font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px;font-size:15px;line-height:1.4">${escapeHtml(label)}</a>`;
}

function layout(input: LayoutInput): string {
  const origin = emailOrigin(input.baseUrl ?? input.cta?.url ?? input.footerLinks[0]?.url);
  const links = [...input.footerLinks,
    { label: "Open StimaPulse", url: origin },
    { label: "Privacy", url: `${origin}/privacy` },
  ];
  const cta = input.cta
    ? `<tr><td style="padding:8px 0 4px">${button(input.cta.label, input.cta.url)}</td></tr>`
    : "";
  const footer = links
    .map(
      (link) =>
        `<a href="${escapeHtml(webUrl(link.url))}" style="color:${BRAND.muted};text-decoration:underline">${escapeHtml(link.label)}</a>`,
    )
    .join(" &nbsp;·&nbsp; ");

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:${BRAND.soft};font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${BRAND.ink}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(input.previewText)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.soft};padding:24px 12px">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6ebe2">
      <tr><td style="background:${BRAND.ink};padding:22px 28px">
        <table role="presentation" cellpadding="0" cellspacing="0" style="display:inline-table">
          <tr>
            <td style="vertical-align:middle;padding-right:10px">
              <a href="${escapeHtml(origin)}" aria-label="StimaPulse home"><img src="cid:${EMAIL_LOGO_CONTENT_ID}" width="36" height="36" alt="S" style="display:block;border:0;border-radius:8px" /></a>
            </td>
            <td style="vertical-align:middle">
              <span style="color:#ffffff;font-size:18px;font-weight:800;letter-spacing:.2px">${BRAND.name}</span>
            </td>
          </tr>
        </table>
      </td></tr>
      <tr><td style="padding:28px">
        <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;color:${BRAND.ink}">${escapeHtml(input.heading)}</h1>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.6;overflow-wrap:break-word;color:#13241F">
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

function textFooter(links: FooterLink[], contextUrl?: string): string {
  const origin = emailOrigin(contextUrl ?? links[0]?.url);
  const rendered = [...links, { label: "Open StimaPulse", url: origin }, { label: "Privacy", url: `${origin}/privacy` }]
    .map(link => `${link.label}: ${webUrl(link.url)}`).join("\n");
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
    previewText: "Confirm your StimaPulse subscription",
    heading,
    bodyHtml,
    cta: { label: "Confirm subscription", url: input.confirmUrl },
    footerLinks: [],
  });
  const text = `Confirm your subscription\n\nThanks for signing up for ${BRAND.name} emails. Open this link to confirm this address:\n${input.confirmUrl}\n\nIf you did not request this, ignore this message - nothing is sent until you confirm.${textFooter([], input.confirmUrl)}`;
  return { subject: "Confirm your StimaPulse subscription", html, text };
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
      : "StimaPulse updates";
  const heading = "You are on the list";
  const bodyHtml = `
    <tr><td style="padding-bottom:12px">Welcome to ${BRAND.name}. You will receive: <strong>${list}</strong>.</td></tr>
    <tr><td style="padding-bottom:14px">We keep it useful and infrequent - real engineering guidance for planning solar, storage, and EV charging across African markets. You can change what you receive or unsubscribe at any time.</td></tr>`;
  const footerLinks: FooterLink[] = [
    { label: "Manage preferences", url: input.preferencesUrl },
    { label: "Unsubscribe", url: input.unsubscribeUrl },
  ];
  const html = layout({
    previewText: "Welcome to StimaPulse emails",
    heading,
    bodyHtml,
    footerLinks,
  });
  const text = `You are on the list\n\nWelcome to ${BRAND.name}. You will receive: ${list}.\n\nWe keep it useful and infrequent - engineering guidance for solar, storage, and EV charging in African markets. Change what you receive or unsubscribe anytime.${textFooter(
    footerLinks,
  )}`;
  return { subject: "Welcome to StimaPulse", html, text };
}

/** Double opt-in: sent when someone joins the early-access waitlist. */
export function renderWaitlistConfirm(input: {
  confirmUrl: string;
}): BrandedEmail {
  const heading = "Confirm your spot on the waitlist";
  const bodyHtml = `
    <tr><td style="padding-bottom:14px">Thanks for your interest in early access to ${BRAND.name}. Tap the button below to confirm this address and secure your place in line. If you did not request this, you can safely ignore this message - your place is not held until you confirm.</td></tr>`;
  const html = layout({
    previewText: "Confirm your StimaPulse early-access waitlist spot",
    heading,
    bodyHtml,
    cta: { label: "Confirm my spot", url: input.confirmUrl },
    footerLinks: [],
  });
  const text = `Confirm your spot on the waitlist\n\nThanks for your interest in early access to ${BRAND.name}. Open this link to confirm this address and secure your place:\n${input.confirmUrl}\n\nIf you did not request this, ignore this message - your place is not held until you confirm.${textFooter([], input.confirmUrl)}`;
  return { subject: "Confirm your StimaPulse early-access spot", html, text };
}

/** Welcome: sent once a waitlist entry is confirmed. Position is optional. */
export function renderWaitlistWelcome(input: {
  position?: number;
  baseUrl?: string;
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
    previewText: "You are on the StimaPulse early-access list",
    baseUrl: input.baseUrl,
    heading,
    bodyHtml,
    footerLinks: [],
  });
  const text = `You are on the early-access list\n\nYou are confirmed for early access to ${BRAND.name}.${placeText}\n\nWe will email you the moment your access is ready. No marketing in between, just the invite when it is your turn.${textFooter([], input.baseUrl)}`;
  return { subject: "You are on the StimaPulse early-access list", html, text };
}

/** Access invitation: describe the sign-in destination without implying provisioning. */
export function renderAccessInvitation(input: { signInUrl: string }): BrandedEmail {
  const heading = "You are invited to StimaPulse";
  const copy = "Use your private invitation to choose a password and create your account. This link is for your email address only and expires in 7 days. After signing in, name your organization and start your first system assessment.";
  return {
    subject: "Your invitation to StimaPulse",
    html: layout({ previewText: "Your StimaPulse early-access invitation", heading,
      bodyHtml: `<tr><td style="padding-bottom:14px">${copy}</td></tr><tr><td style="padding-bottom:14px">If you were not expecting this invitation, you can ignore it.</td></tr>`,
      cta: { label: "Set up my account", url: input.signInUrl }, footerLinks: [] }),
    text: `${heading}\n\n${copy}\n\n${webUrl(input.signInUrl)}\n\nIf you were not expecting this invitation, you can ignore it.${textFooter([], input.signInUrl)}`,
  };
}

/** Reminder keeps the original buyer-issued secure link authoritative. */
export function renderQuotationReminder(): BrandedEmail {
  const heading = "A quotation request is waiting for you";
  const copy = "A buyer has invited you to submit a quotation through StimaPulse. Open the secure link in the original invitation to review the request and respond. If you cannot find it, ask the buyer for a replacement link.";
  return {
    subject: "Reminder: your quotation invitation on StimaPulse",
    html: layout({ previewText: heading, heading,
      bodyHtml: `<tr><td style="padding-bottom:14px">${copy}</td></tr>`, footerLinks: [] }),
    text: `${heading}\n\n${copy}${textFooter([])}`,
  };
}

/** Admin-written content is plain text, never executable email HTML. */
export function renderAnnouncement(input: {
  subject: string; body: string; baseUrl: string;
  unsubscribeUrl?: string; preferencesUrl?: string;
}): BrandedEmail {
  const subject = input.subject.trim().replace(/[\r\n]+/g, " ");
  const links: FooterLink[] = [];
  if (input.preferencesUrl) links.push({ label: "Manage preferences", url: input.preferencesUrl });
  if (input.unsubscribeUrl) links.push({ label: "Unsubscribe", url: input.unsubscribeUrl });
  const paragraphs = input.body.trim().split(/\n\s*\n/).map(p =>
    `<tr><td style="padding-bottom:14px">${escapeHtml(p).replace(/\n/g, "<br>")}</td></tr>`).join("");
  return { subject,
    html: layout({ heading: subject, previewText: input.body.trim().slice(0, 120),
      bodyHtml: paragraphs, footerLinks: links, baseUrl: input.baseUrl }),
    text: `${subject}\n\n${input.body.trim()}${textFooter(links, input.baseUrl)}`,
  };
}


export function renderOrganizationSetup(input: { signInUrl: string }): BrandedEmail {
  const heading = "Finish setting up your StimaPulse workspace";
  const copy = "Your StimaPulse account is ready, but you have not set up an organization yet. Sign in with your existing account, name your organization, then choose Full assessment to enter your site and energy needs and plan your system. You do not need a second account.";
  return {
    subject: "Set up your organization and first system on StimaPulse",
    html: layout({ previewText: heading, heading,
      bodyHtml: `<tr><td style="padding-bottom:14px">${copy}</td></tr>`,
      cta: { label: "Set up my workspace", url: input.signInUrl }, footerLinks: [] }),
    text: `${heading}\n\n${copy}\n\n${webUrl(input.signInUrl)}${textFooter([], input.signInUrl)}`,
  };
}


/** Provider-generated authentication messages always use the platform brand. */
export function renderAuthenticationEmail(input: { type: "sign-in" | "email-verification" | "forget-password"; code?: string; link?: string; expiresAt: string; baseUrl: string }): BrandedEmail {
  const heading = input.type === "email-verification" ? "Verify your StimaPulse email" : input.type === "forget-password" ? "Reset your StimaPulse password" : "Sign in to StimaPulse";
  const expiry = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(input.expiresAt));
  const code = input.code ? `<tr><td style="padding:20px 0;font-size:32px;font-weight:700;letter-spacing:6px;text-align:center">${escapeHtml(input.code)}</td></tr>` : "";
  const instruction = input.code ? "Enter this code on the StimaPulse screen that requested it. Never share it with anyone." : "Use the secure button below to continue. Never share this link with anyone.";
  const path = input.type === "email-verification" ? "/auth/verify-email" : input.type === "forget-password" ? "/auth/forgot-password" : "/auth/sign-in";
  const url = input.link ?? `${publicAppOrigin(input.baseUrl)}${path}`;
  return { subject: heading,
    html: layout({ heading, previewText: heading, baseUrl: input.baseUrl, footerLinks: [], bodyHtml: `<tr><td>${instruction}</td></tr>${code}<tr><td style="padding:14px 0">Expires ${escapeHtml(expiry)} (Nairobi time). If you did not request this, ignore this email.</td></tr>`, cta: { label: input.code ? "Open StimaPulse" : "Continue securely", url } }),
    text: `${heading}\n\n${instruction}\n\n${input.code ? `Code: ${input.code}\n\n` : ""}${url}\n\nExpires ${expiry} (Nairobi time). If you did not request this, ignore this email.${textFooter([], input.baseUrl)}`,
  };
}

export function renderTeamInvitation(input: { organizationName: string; role: string; url: string }): BrandedEmail {
  const heading = "You have been invited to a StimaPulse team";
  const lines = [`An organization manager invited you to ${input.organizationName} as ${input.role}.`, "Sign in with the verified email this invitation was sent to. Accepting adds this workspace to your account. The invitation expires in seven days and can only be used once.", "If you were not expecting this invitation, ignore it. Your existing workspaces are unchanged."];
  const origin = new URL(input.url).origin;
  return { subject: "StimaPulse team invitation", html: layout({ heading, previewText: heading, baseUrl: origin, footerLinks: [], bodyHtml: lines.map(line => `<tr><td style="padding-bottom:14px">${escapeHtml(line)}</td></tr>`).join(""), cta: { label: "Review invitation", url: input.url } }), text: `${heading}\n\n${lines.join("\n\n")}\n\n${input.url}${textFooter([], origin)}` };
}
export function renderCustomerNotice(input: { kind: "plan-renewal" | "plan-expired" | "support-request" | "support-confirmed"; organizationName: string; supportId?: string; subject?: string; expiresAt?: string; baseUrl: string }): BrandedEmail {
  const support = input.kind.startsWith("support-");
  const admin = input.kind === "support-request";
  const heading = support ? (admin ? "A customer needs assistance" : "Your support request is saved") : input.kind === "plan-expired" ? "Your Pro subscription has expired" : "Your Pro subscription is due for renewal";
  const expiry = input.expiresAt ? new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", dateStyle: "long" }).format(new Date(new Date(input.expiresAt).getTime() - 1)) : "";
  const lines = support ? [`Reference: ${input.supportId}.`, `Subject: ${input.subject}.`, `Organization: ${input.organizationName}.`, "Open the dashboard to view the request. Do not send passwords or API keys."] : [`The Pro subscription for ${input.organizationName} is valid through ${expiry} (Nairobi time).`, input.kind === "plan-expired" ? "Free allowances now apply. Your projects and saved results remain available." : "Request renewal in Plan and usage. Payments are arranged externally; no automatic charge will occur."];
  const url = `${publicAppOrigin(input.baseUrl)}${admin ? "/workspace/admin/support" : support ? "/workspace/support" : "/workspace/subscription"}`;
  return { subject: `StimaPulse: ${heading}`, html: layout({ heading, previewText: heading, baseUrl: input.baseUrl, footerLinks: [], bodyHtml: lines.map(line => `<tr><td style="padding-bottom:14px">${escapeHtml(line)}</td></tr>`).join(""), cta: { label: support ? "View support request" : "View plan and usage", url } }), text: `${heading}\n\n${lines.join("\n\n")}\n\n${url}${textFooter([], input.baseUrl)}` };
}

export function renderAdminUserAlert(input: {
  kind: "account-created" | "organization-created";
  userName: string;
  userEmail: string;
  organizationName?: string;
  baseUrl: string;
}): BrandedEmail {
  const isOrg = input.kind === "organization-created";
  const heading = isOrg ? "New organization onboarded" : "New account registered";
  const subject = isOrg
    ? `[StimaPulse] New workspace: ${input.organizationName ?? "Organization"}`
    : `[StimaPulse] New user registered: ${input.userName} (${input.userEmail})`;
  const lines = isOrg
    ? [
        `Organization: ${input.organizationName}.`,
        `Owner: ${input.userName} (${input.userEmail}).`,
        "This organization is ready to build with full free access. No payment or plan activation is needed.",
      ]
    : [
        `Name: ${input.userName}.`,
        `Email: ${input.userEmail}.`,
        "This user completed account setup through a private invitation and can now create an organization.",
      ];
  const url = `${publicAppOrigin(input.baseUrl)}${isOrg ? "/workspace/admin/organizations" : "/workspace/admin"}`;
  return {
    subject,
    html: layout({
      heading,
      previewText: subject,
      baseUrl: input.baseUrl,
      footerLinks: [],
      bodyHtml: lines.map((line) => `<tr><td style="padding-bottom:14px">${escapeHtml(line)}</td></tr>`).join(""),
      cta: { label: isOrg ? "View organizations" : "Open admin dashboard", url },
    }),
    text: `${heading}\n\n${lines.join("\n\n")}\n\n${url}${textFooter([], input.baseUrl)}`,
  };
}
