"use server";
import { createHash } from "node:crypto";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { privilegedDenial, recordPrivilegedDenial, PrivilegedAccessError } from "@/lib/privileged-access";
import { recordPlatformAction } from "@/lib/platform-audit";
import { notifyRecipient, notifyConfirmedUsers, revokeInvitation } from "@/features/access-invitations/service";

const recipientHash = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

async function requireAdmin() {
  const { data } = await auth.getSession();
  const denial = privilegedDenial(data);
  if (denial) {
    await recordPrivilegedDenial(data, "admin.invite", denial);
    if (denial !== "reauthentication_required") redirect("/workspace");
    throw new PrivilegedAccessError(denial);
  }
  return data!.user.id;
}
export async function sendInviteAction(email: string): Promise<void> {
  const actor = await requireAdmin();
  await recordPlatformAction(actor, "admin.invite.requested", { recipientHash: recipientHash(email) });
  const outcome = await notifyRecipient(email, true);
  await recordPlatformAction(actor, "admin.invite.completed", { outcome, recipientHash: recipientHash(email) });
  revalidatePath("/workspace/admin/invites");
}
export type NotificationState = { message?: string; error?: string };
export async function notifyAccessAction(_previous: NotificationState, formData: FormData): Promise<NotificationState> {
  try {
    const actor = await requireAdmin();
    const email = formData.get("email");
    const scope = formData.get("scope");
    if (scope !== "single" && scope !== "bulk") return { error: "Choose an invitation action and try again." };
    if (scope === "single" && (typeof email !== "string" || !email.trim())) return { error: "Enter the email address to invite." };
    const target: Record<string, string> = scope === "single" ? { recipientHash: recipientHash(String(email)) } : {};
    await recordPlatformAction(actor, "admin.access-notifications.requested", { audience: scope, ...target });
    let result;
    if (scope === "single") {
      const outcome = await notifyRecipient(String(email), true);
      result = { sent: outcome === "sent" ? 1 : 0, skipped: outcome === "skipped" ? 1 : 0, failed: 0 };
    } else result = await notifyConfirmedUsers();
    await recordPlatformAction(actor, "admin.access-notifications.completed", { ...result, ...target });
    revalidatePath("/workspace/admin/invites");
    if (scope === "single") {
      if (result.sent === 1) return { message: `1 notification sent: Invitation delivered successfully to ${email}. Their private link is active for 7 days.` };
      return { message: `${email} already has an active workspace or valid invitation. Check the table below.` };
    }
    return { message: `${result.sent} notification(s) sent. ${result.skipped} already notified or set up. ${result.failed} need attention. Check notification status before resending.` };
  } catch (error) {
    unstable_rethrow(error);
    return { error: error instanceof PrivilegedAccessError ? error.message : "The request could not be completed. Check notification status and email settings before trying again." };
  }
}

export async function revokeAccessAction(_previous: NotificationState, formData: FormData): Promise<NotificationState> {
  try {
    const actor = await requireAdmin();
    const email = String(formData.get("email") ?? "");
    await recordPlatformAction(actor, "admin.invite.revoke-requested", { recipientHash: recipientHash(email) });
    const revoked = await revokeInvitation(email);
    await recordPlatformAction(actor, "admin.invite.revoked", { revoked, recipientHash: recipientHash(email) });
    revalidatePath("/workspace/admin/invites");
    return { message: revoked ? "Invitation revoked. Its link can no longer create an account." : "This invitation has already been used or revoked." };
  } catch (error) {
    unstable_rethrow(error);
    return { error: error instanceof PrivilegedAccessError ? error.message : "We could not confirm revocation. Refresh the invitation status before trying again." };
  }
}
