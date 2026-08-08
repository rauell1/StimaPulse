import Link from "next/link";
import { confirmAccountDeletion } from "@/features/account-deletion/actions";
import { readEmailToken } from "@/lib/email/tokens";
import { LogoMark } from "@/features/brand/logo";

export const metadata = {
  title: "Delete account | SafariCharge V2.1",
  robots: { index: false },
};

export default async function DeleteAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; invalid?: string; error?: string }>;
}) {
  const query = await searchParams;
  const token = query.token ?? "";
  const verified = readEmailToken(token, "delete-account");

  if (!verified.ok || query.invalid) {
    return (
      <main className="auth-page auth-page-single">
        <section className="auth-panel">
          <Link className="brand" href="/" aria-label="SafariCharge home">
            <LogoMark size={28} />
            <span>SafariCharge</span>
            <small>V2.1</small>
          </Link>
          <p className="eyebrow"><span /> Account deletion</p>
          <h1>This link is not valid.</h1>
          <p className="auth-intro">
            The confirmation link is invalid or has expired. Sign in and request
            a new account deletion email.
          </p>
          <Link className="primary-button" href="/auth/sign-in">
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-page auth-page-single">
      <section className="auth-panel account-delete-confirm">
        <Link className="brand" href="/" aria-label="SafariCharge home">
          <LogoMark size={28} />
          <span>SafariCharge</span>
          <small>V2.1</small>
        </Link>
        <p className="eyebrow"><span /> Permanent action</p>
        <h1>Delete your account?</h1>
        <p className="auth-intro">
          You are deleting the SafariCharge account for <strong>{verified.email}</strong>.
          Your projects, scenarios, runs, reports, organization memberships and
          email preferences will be permanently erased. This cannot be undone.
        </p>
        {query.error && (
          <p className="auth-error" role="alert">
            We could not finish deleting the account. Nothing has been reported
            as complete. Please try again or contact support.
          </p>
        )}
        <form action={confirmAccountDeletion}>
          <input type="hidden" name="token" value={token} />
          <button className="danger-button" type="submit">
            Yes, permanently delete my account
          </button>
          <Link className="oauth-button" href="/workspace/account">Cancel</Link>
        </form>
      </section>
    </main>
  );
}
