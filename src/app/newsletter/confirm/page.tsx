import Link from "next/link";
import { headers } from "next/headers";
import { baseUrlFromHeaders } from "@/lib/http/base-url";
import { confirmSubscription } from "@/features/newsletter/service";
import { LogoMark } from "@/features/brand/logo";

export const metadata = {
  title: "Confirm subscription | SafariCharge",
  robots: { index: false },
};

/**
 * Landing target for the confirmation link in the double opt-in email. It
 * verifies the signed token, marks the subscriber confirmed, and reports the
 * outcome. Rendering server-side keeps the token off the client.
 */
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const baseUrl = baseUrlFromHeaders(await headers());
  const result = token
    ? await confirmSubscription(token, baseUrl)
    : ({ status: "invalid" } as const);

  const confirmed =
    result.status === "confirmed" || result.status === "already-confirmed";

  return (
    <main className="auth-page auth-page-single">
      <section className="auth-panel">
        <Link className="brand" href="/" aria-label="SafariCharge home">
          <LogoMark size={28} />
          <span>SafariCharge</span>
          <small>V2.1</small>
        </Link>
        {confirmed ? (
          <>
            <p className="eyebrow">
              <span /> Subscription confirmed
            </p>
            <h1>You are all set.</h1>
            <p className="auth-intro">
              Your email is confirmed and you will now receive relevant
              SafariCharge updates. You can change your preferences or
              unsubscribe from any email.
            </p>
          </>
        ) : (
          <>
            <p className="eyebrow">
              <span /> Link problem
            </p>
            <h1>This link is invalid or expired.</h1>
            <p className="auth-intro">
              Confirmation links expire after 48 hours. Please subscribe again
              from the homepage to receive a fresh link.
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
