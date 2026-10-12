import { serverEnv } from "@/lib/config/env";
import { Suspense } from "react";
import { AuthForm } from "@/features/authentication/components/auth-form";

export const metadata = { title: "Sign in" };

// AuthForm reads the ?next= search param, which requires a Suspense boundary
// so the rest of the page can still be statically rendered.
export default function SignInPage() {
  // Session refresh can write cookies, so it must run through the browser's
  // auth Route Handler rather than during this Server Component render.
  return (
    <Suspense>
      <AuthForm registrationsEnabled={serverEnv().PUBLIC_REGISTRATIONS_ENABLED} />
    </Suspense>
  );
}
