"use server";

import { recordPlatformAction } from "@/lib/platform-audit";
import { auth } from "@/lib/auth";
import { assertPrivileged, PrivilegedAccessError } from "@/lib/privileged-access";
import { db } from "@/db";
import { waitlistEntries, emailSubscribers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sendEmail } from "@/lib/email/client";
import { logger } from "@/lib/observability/logger";
import { headers } from "next/headers";
import { baseUrlFromHeaders } from "@/lib/http/base-url";
import { renderAnnouncement } from "@/lib/email/templates";
import { listUnsubscribeHeaders, unsubscribeUrl } from "@/features/newsletter/service";

export async function sendNewsletterAction(formData: FormData) {
  const { data } = await auth.getSession();
  let session;
  try { session = await assertPrivileged(data, "admin.newsletter"); }
  catch (error) { return { error: error instanceof PrivilegedAccessError ? error.message : "Unauthorized" }; }

  const subject = formData.get("subject") as string;
  const body = formData.get("body") as string;
  const target = formData.get("target") as string; // 'waitlist', 'newsletter', or 'both'

  if (typeof subject !== "string" || typeof body !== "string" || !subject.trim() || !body.trim() || !["waitlist", "newsletter", "both"].includes(target)) {
    return { error: "Missing required fields" };
  }

  await recordPlatformAction(session.user.id, "admin.newsletter.requested", { target });
  const recipients = new Set<string>();
  const unsubscribeTokens = new Map<string, string>();
  const baseUrl = baseUrlFromHeaders(await headers());

  if (target === "waitlist" || target === "both") {
    const waitlist = await db()
      .select({ email: waitlistEntries.email })
      .from(waitlistEntries)
      .where(eq(waitlistEntries.status, "confirmed"));
    waitlist.forEach((r) => recipients.add(r.email));
  }

  if (target === "newsletter" || target === "both") {
    const subscribers = await db()
      .select({ email: emailSubscribers.email, unsubscribeToken: emailSubscribers.unsubscribeToken })
      .from(emailSubscribers)
      .where(eq(emailSubscribers.status, "subscribed"));
    subscribers.forEach((r) => {
      recipients.add(r.email);
      unsubscribeTokens.set(r.email, r.unsubscribeToken);
    });
  }

  const emails = Array.from(recipients);
  if (emails.length === 0) {
    return { error: "No confirmed recipients found for the selected audience." };
  }

  try {
    const deliveries = await Promise.allSettled(emails.map(email => {
      const token = unsubscribeTokens.get(email);
      const message = renderAnnouncement({ subject, body, baseUrl,
        unsubscribeUrl: token ? unsubscribeUrl(baseUrl, token) : undefined,
        preferencesUrl: token ? `${baseUrl}/workspace/account` : undefined });
      return sendEmail({
        to: email,
        ...message,
        headers: token ? listUnsubscribeHeaders(baseUrl, token) : undefined,
      });
    }));
    const count = deliveries.filter(result => result.status === "fulfilled" && result.value.status === "sent").length;
    const failed = emails.length - count;
    await recordPlatformAction(session.user.id, "admin.newsletter.delivery", { sent: count, failed });
    if (failed) {
      logger.error("newsletter incomplete", { sent: count, failed });
      return { error: `Sent to ${count} recipients; ${failed} deliveries failed or were skipped. Retrying the whole audience may send duplicates.`, count };
    }

    return { success: true, count };
  } catch (err) {
    logger.error("Failed to broadcast newsletter", { error: String(err) });
    return { error: "Failed to send to some or all recipients." };
  }
}
