import { Suspense } from "react";
import { AuthForm } from "@/features/authentication/components/auth-form";
import { serverEnv } from "@/lib/config/env";

export const metadata = { title: "Sign in | SafariCharge V2" };

// AuthForm reads the ?next= search param, which requires a Suspense boundary
// so the rest of the page can still be statically rendered.
export default function SignInPage() {
  return (
    <Suspense>
      <AuthForm
        registrationsEnabled={serverEnv().PUBLIC_REGISTRATIONS_ENABLED}
      />
    </Suspense>
  );
}
