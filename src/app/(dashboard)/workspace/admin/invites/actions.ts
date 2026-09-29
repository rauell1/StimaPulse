"use server";

import { redirect } from "next/navigation";
import { recordPlatformAction } from "@/lib/platform-audit";
import { auth } from "@/lib/auth";
import { privilegedDenial, recordPrivilegedDenial, PrivilegedAccessError } from "@/lib/privileged-access";
import { INVITES_UNAVAILABLE_MESSAGE } from "./messages";
import { sendEmail } from "@/lib/email/client";
import { serverEnv } from "@/lib/config/env";
import { revalidatePath } from "next/cache";

export async function sendInviteAction(email: string): Promise<void> {
  // 1. Auth check - superadmin only
  const { data } = await auth.getSession();
  const denial = privilegedDenial(data);
  if (denial) {
    await recordPrivilegedDenial(data, "admin.invite", denial);
    if (denial !== "reauthentication_required") redirect("/workspace");
    throw new PrivilegedAccessError(denial);
  }
  const session = data!;

  if (!email || !email.includes("@")) {
    throw new Error("Invalid email address.");
  }

  const env = serverEnv();
  // The emailed link only works when self-service sign-up is open. While it is
  // closed, accounts must be provisioned by the owner (docs/RECOVERY_AND_OPERATIONS.md).
  if (!env.PUBLIC_REGISTRATIONS_ENABLED) {
    await recordPrivilegedDenial(session, "admin.invite", "failed");
    throw new Error(INVITES_UNAVAILABLE_MESSAGE);
  }
  const signupUrl = `${env.APP_BASE_URL ?? ""}/auth/sign-in`;

  const html = `
<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto">
  <h2>You're invited to StimaPulse</h2>
  <p>Your early access has been approved. Click below to create your account.</p>
  <a href="${signupUrl}" style="background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block">Create your account</a>
  <p style="color:#666;font-size:0.875rem">If you didn't request this, ignore this email.</p>
</div>
`.trim();

  await recordPlatformAction(session.user.id, "admin.invite.requested");
  const delivery = await sendEmail({
    to: email,
    subject: "You're invited to StimaPulse - Create your account",
    html,
    text: `You're invited to StimaPulse. Your early access has been approved.\n\nCreate your account here: ${signupUrl}\n\nIf you didn't request this, ignore this email.`,
  });

  if (delivery.status !== "sent") throw new Error("Invitation was not delivered.");
  await recordPlatformAction(session.user.id, "admin.invite.sent");
  revalidatePath("/workspace/admin/invites");
}
