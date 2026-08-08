import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";

export const metadata = {
  title: "Account deleted | SafariCharge V2.1",
  robots: { index: false },
};

export default function AccountDeletedPage() {
  return (
    <main className="auth-page auth-page-single">
      <section className="auth-panel">
        <Link className="brand" href="/" aria-label="SafariCharge home">
          <LogoMark size={28} />
          <span>SafariCharge</span>
          <small>V2.1</small>
        </Link>
        <p className="eyebrow"><span /> Account deleted</p>
        <h1>Your account has been deleted.</h1>
        <p className="auth-intro">
          Your SafariCharge account and associated application data have been
          permanently removed.
        </p>
        <Link className="primary-button" href="/">Return home</Link>
      </section>
    </main>
  );
}
