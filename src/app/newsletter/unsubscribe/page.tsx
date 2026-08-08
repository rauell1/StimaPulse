import Link from "next/link";
import { unsubscribeByToken } from "@/features/newsletter/service";
import { ResubscribeButton } from "@/features/newsletter/components/resubscribe-button";
import { LogoMark } from "@/features/brand/logo";

export const metadata = {
  title: "Unsubscribe | SafariCharge",
  robots: { index: false },
};

/**
 * Human-facing unsubscribe page reached from the footer link. Performs the
 * unsubscribe from the per-subscriber token and offers a one-tap resubscribe in
 * case the click was accidental. The RFC 8058 one-click header points at the
 * POST endpoint instead; this page is for people, not mail clients.
 */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const result = token
    ? await unsubscribeByToken(token)
    : ({ status: "not-found" } as const);

  return (
    <main className="auth-page auth-page-single">
      <section className="auth-panel">
        <Link className="brand" href="/" aria-label="SafariCharge home">
          <LogoMark size={28} />
          <span>SafariCharge</span>
          <small>V2.1</small>
        </Link>
        {result.status === "unsubscribed" ? (
          <>
            <p className="eyebrow">
              <span /> Unsubscribed
            </p>
            <h1>You are unsubscribed.</h1>
            <p className="auth-intro">
              You will no longer receive SafariCharge marketing emails. Important
              account and security messages are unaffected.
            </p>
            {token && <ResubscribeButton token={token} />}
          </>
        ) : (
          <>
            <p className="eyebrow">
              <span /> Link problem
            </p>
            <h1>This unsubscribe link is not valid.</h1>
            <p className="auth-intro">
              The link may be incomplete. You can manage your preferences from
              your account page instead.
            </p>
          </>
        )}
        <Link className="auth-switch" href="/">
          Return home
        </Link>
      </section>
    </main>
  );
}
