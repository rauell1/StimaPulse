"use server";

import { redirect } from "next/navigation";
import { recordPlatformAction } from "@/lib/platform-audit";
import { auth } from "@/lib/auth";
import { privilegedDenial, recordPrivilegedDenial, PrivilegedAccessError } from "@/lib/privileged-access";
import { INVITES_UNAVAILABLE_MESSAGE } from "./messages";
import { sendEmail } from "@/lib/email/client";
import { serverEnv } from "@/lib/config/env";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { baseUrlFromHeaders } from "@/lib/http/base-url";
import { renderAccessInvitation } from "@/lib/email/templates";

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
  const signupUrl = new URL("/auth/sign-in", baseUrlFromHeaders(await headers())).toString();
  const message = renderAccessInvitation({ signInUrl: signupUrl });

  await recordPlatformAction(session.user.id, "admin.invite.requested");
  const delivery = await sendEmail({
    to: email,
    ...message,
  });

  if (delivery.status !== "sent") throw new Error("Invitation was not delivered.");
  await recordPlatformAction(session.user.id, "admin.invite.sent");
  revalidatePath("/workspace/admin/invites");
}
