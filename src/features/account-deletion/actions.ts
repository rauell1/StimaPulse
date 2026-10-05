"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { sendEmail } from "@/lib/email/client";
import { renderAccountDeletion } from "@/lib/email/templates";
import { createEmailToken, readEmailToken } from "@/lib/email/tokens";
import { baseUrlFromHeaders } from "@/lib/http/base-url";
import { logger } from "@/lib/observability/logger";
import { deleteAccount } from "./service";

export async function requestAccountDeletion(): Promise<void> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const token = createEmailToken({
    purpose: "delete-account",
    email: session.user.email,
    subject: session.user.id,
    ttlSeconds: 3600,
  });
  const baseUrl = baseUrlFromHeaders(await headers());
  const confirmUrl = `${baseUrl}/account/delete?token=${encodeURIComponent(token)}`;
  const message = renderAccountDeletion({ confirmUrl });
  await sendEmail({
    to: session.user.email,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
  redirect("/workspace/account?deletion=requested");
}

export async function confirmAccountDeletion(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const verified = readEmailToken(token, "delete-account");
  if (!verified.ok || !verified.subject) redirect("/account/delete?invalid=1");

  const currentUserId=(await auth.getSession()).data?.user.id;
  let deletionStatus:"completed"|"pending"="pending";
  try {
    deletionStatus=(await deleteAccount({
      authUserId: verified.subject,
      email: verified.email,
    })).status;
  } catch (error) {
    logger.error("account erasure failed", {
      errorType: error instanceof Error ? error.name : "UnknownError",
    });
    redirect(`/account/delete?token=${encodeURIComponent(token)}&error=1`);
  }

  if (currentUserId === verified.subject) {
    await auth.signOut().catch(() => undefined);
  }
  redirect(deletionStatus==="completed"?"/account/deleted":"/account/deletion-pending");
}
