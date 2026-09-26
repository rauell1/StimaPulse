"use server";

import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { waitlistEntries, emailSubscribers } from "@/db/schema";
import { eq } from "drizzle-orm";
// Assume sendEmail exists in "@/lib/email/client"
import { sendEmail } from "@/lib/email/client";
import { logger } from "@/lib/observability/logger";

export async function sendNewsletterAction(formData: FormData) {
  const { data: session } = await auth.getSession();
  if (!session?.user || !isSuperAdmin(session.user.email)) {
    return { error: "Unauthorized" };
  }

  const subject = formData.get("subject") as string;
  const body = formData.get("body") as string;
  const target = formData.get("target") as string; // 'waitlist', 'newsletter', or 'both'

  if (!subject || !body || !target) {
    return { error: "Missing required fields" };
  }

  let recipients: Set<string> = new Set();

  if (target === "waitlist" || target === "both") {
    const waitlist = await db()
      .select({ email: waitlistEntries.email })
      .from(waitlistEntries)
      .where(eq(waitlistEntries.status, "confirmed"));
    waitlist.forEach((r: any) => recipients.add(r.email));
  }

  if (target === "newsletter" || target === "both") {
    const subscribers = await db()
      .select({ email: emailSubscribers.email })
      .from(emailSubscribers)
      .where(eq(emailSubscribers.status, "subscribed"));
    subscribers.forEach((r: any) => recipients.add(r.email));
  }

  const emails = Array.from(recipients);
  if (emails.length === 0) {
    return { error: "No confirmed recipients found for the selected audience." };
  }

  try {
    // Note: In a real production environment, you would queue these or use a batch API.
    // For this prototype, we'll dispatch them concurrently using the existing email client.
    await Promise.all(emails.map(email => 
      sendEmail({
        to: email,
        subject,
        html: `<div>${body.replace(/\n/g, "<br />")}</div><br/><br/><small>Sent via StimaPulse</small>`,
        text: body,
      }).catch(err => {
        logger.error(`Failed to send newsletter to ${email}`, { error: String(err) });
      })
    ));

    return { success: true, count: emails.length };
  } catch (err) {
    logger.error("Failed to broadcast newsletter", { error: String(err) });
    return { error: "Failed to send to some or all recipients." };
  }
}
