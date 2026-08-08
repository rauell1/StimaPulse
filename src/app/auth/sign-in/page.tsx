import { Suspense } from "react";
import { AuthForm } from "@/features/authentication/components/auth-form";

export const metadata = { title: "Sign in | SafariCharge V2.1" };

// AuthForm reads the ?next= search param, which requires a Suspense boundary
// so the rest of the page can still be statically rendered.
export default function SignInPage() {
  return (
    <Suspense>
      <AuthForm />
    </Suspense>
  );
}
