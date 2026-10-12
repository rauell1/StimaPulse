import { redirect } from "next/navigation";
import { serverEnv } from "@/lib/config/env";
import { InviteForm } from "../invite/invite-form";
export const metadata = { title: "Create an account", robots: { index: false, follow: false } };
export default function RegisterPage() {
  if (!serverEnv().PUBLIC_REGISTRATIONS_ENABLED) redirect("/auth/sign-in");
  return <InviteForm publicRegistration />;
}
