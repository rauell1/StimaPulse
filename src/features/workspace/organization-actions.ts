"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";

export async function switchOrganizationAction(formData: FormData): Promise<void> {
  const organizationId = formData.get("organizationId");
  if (typeof organizationId !== "string") return;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor) return;

  const cookieStore = await cookies();
  // Expire the legacy path-scoped preference before installing the API-visible one.
  cookieStore.set("StimaPulse-org", "", { path: "/workspace", maxAge: 0 });
  cookieStore.set("StimaPulse-org-v2", organizationId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/workspace");
}
