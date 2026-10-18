import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";

export const metadata = {
  title: "Account deleted",
  robots: { index: false },
};

export default function AccountDeletedPage() {
  return (
    <main id="main-content" tabIndex={-1} className="auth-page auth-page-single">
      <section className="auth-panel">
        <Link className="brand" href="/" aria-label="StimaPulse home">
          <LogoMark size={28} />
          <span>StimaPulse</span>
        </Link>
        <p className="eyebrow"><span /> Account deleted</p>
        <h1>Your account has been deleted.</h1>
        <p className="auth-intro">
          Your StimaPulse account and associated application data have been
          permanently removed.
        </p>
        <Link className="primary-button" href="/">Return home</Link>
      </section>
    </main>
  );
}
