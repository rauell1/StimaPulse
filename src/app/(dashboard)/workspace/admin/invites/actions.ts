"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { sendEmail } from "@/lib/email/client";
import { serverEnv } from "@/lib/config/env";
import { revalidatePath } from "next/cache";

export async function sendInviteAction(email: string): Promise<void> {
  // 1. Auth check — superadmin only
  const { data: session } = await auth.getSession();
  if (!isSuperAdmin(session?.user?.email)) {
    redirect("/workspace");
  }

  if (!email || !email.includes("@")) {
    throw new Error("Invalid email address.");
  }

  const env = serverEnv();
  const signupUrl = `${env.APP_BASE_URL ?? ""}/auth/sign-in`;

  const html = `
<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto">
  <h2>You're invited to StimaPulse</h2>
  <p>Your early access has been approved. Click below to create your account.</p>
  <a href="${signupUrl}" style="background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block">Create your account</a>
  <p style="color:#666;font-size:0.875rem">If you didn't request this, ignore this email.</p>
</div>
`.trim();

  await sendEmail({
    to: email,
    subject: "You're invited to StimaPulse — Create your account",
    html,
    text: `You're invited to StimaPulse. Your early access has been approved.\n\nCreate your account here: ${signupUrl}\n\nIf you didn't request this, ignore this email.`,
  });

  revalidatePath("/workspace/admin/invites");
}
