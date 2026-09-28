import { notFound } from "next/navigation";
import { EmailVerificationForm, ForgotPasswordForm, ResetPasswordForm } from "@/features/authentication/components/recovery-form";

export const metadata = { title: "Account recovery", robots: { index: false } };

export default async function RecoveryPage({ params, searchParams }: { params: Promise<{ view: string }>; searchParams: Promise<{ token?: string }> }) {
  const [{ view }, { token }] = await Promise.all([params, searchParams]);
  if (view === "forgot-password") return <ForgotPasswordForm />;
  if (view === "reset-password") return <ResetPasswordForm token={token ?? null} />;
  if (view === "verify-email") return <EmailVerificationForm />;
  notFound();
}
