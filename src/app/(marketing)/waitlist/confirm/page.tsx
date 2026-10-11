import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";
import { headers } from "next/headers";
import { baseUrlFromHeaders } from "@/lib/http/base-url";
import { confirmWaitlist } from "@/features/waitlist/service";

export const metadata = {
  title: "Confirm waitlist | StimaPulse",
  robots: { index: false },
};

/**
 * Landing target for the confirmation link in the double opt-in waitlist email.
 * Verifies the signed token, marks the entry confirmed, and shows the person
 * their place in line. Rendering server-side keeps the token off the client.
 */
export default async function WaitlistConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const result = token
    ? await confirmWaitlist(token, baseUrlFromHeaders(await headers()))
    : ({ status: "invalid" } as const);

  const confirmed =
    result.status === "confirmed" || result.status === "already-confirmed";

  return (
    <main className="auth-page auth-page-single">
      <section className="auth-panel">
        <Link className="brand" href="/" aria-label="StimaPulse home">
          <LogoMark size={28} />
          <span>StimaPulse</span>
        </Link>
        {confirmed ? (
          <>
            <p className="eyebrow">
              <span /> You are on the list
            </p>
            <h1>You are in line for early access.</h1>
            <p className="auth-intro">
              {result.position > 0
                ? `You are number ${result.position} on the StimaPulse early-access waitlist. `
                : "Your spot is confirmed. "}
              We will email you the moment your access is ready.
            </p>
          </>
        ) : (
          <>
            <p className="eyebrow">
              <span /> Link problem
            </p>
            <h1>This link is invalid or expired.</h1>
            <p className="auth-intro">
              Waitlist confirmation links expire after 48 hours. Please join
              again from the homepage to receive a fresh link.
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
