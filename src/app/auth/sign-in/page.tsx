import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { AuthForm } from "@/features/authentication/components/auth-form";

export const metadata = { title: "Sign in | SafariCharge V2.1" };

// AuthForm reads the ?next= search param, which requires a Suspense boundary
// so the rest of the page can still be statically rendered.
export default async function SignInPage() {
  const { data: session } = await auth.getSession();
  if (session?.user) redirect("/workspace");
  return (
    <Suspense>
      <AuthForm />
    </Suspense>
  );
}
