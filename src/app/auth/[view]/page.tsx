import { notFound } from "next/navigation";
import { ForgotPasswordForm, ResetPasswordForm } from "@/features/authentication/components/recovery-form";
import { firstSearchParam, recoveryFailureMessage } from "@/features/authentication/lib/recovery-response";

export const metadata = { title: "Account recovery", robots: { index: false } };

export default async function RecoveryPage({ params, searchParams }: { params: Promise<{ view: string }>; searchParams: Promise<{ token?: string | string[]; error?: string | string[] }> }) {
  const [{ view }, query] = await Promise.all([params, searchParams]);
  if (view === "forgot-password") return <ForgotPasswordForm />;
  if (view === "reset-password") {
    const token = firstSearchParam(query.token);
    const providerError = firstSearchParam(query.error);
    const initialError = providerError
      ? recoveryFailureMessage({ code: providerError }, "This reset link could not be used.")
      : undefined;
    return <ResetPasswordForm token={token} initialError={initialError} />;
  }
  notFound();
}
