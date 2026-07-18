import Link from "next/link";

export const metadata = {
  title: "Account deleted | SafariCharge V2",
  robots: { index: false },
};

export default function AccountDeletedPage() {
  return (
    <main className="auth-page auth-page-single">
      <section className="auth-panel">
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
