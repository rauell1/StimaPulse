import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The requested StimaPulse page could not be found.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <PublicShell>
      <div className="shell fault-page">
        <p className="eyebrow">
          <span /> Page not found
        </p>
        <h1>That page doesn&apos;t exist.</h1>
        <p className="fault-detail">
          The address may be wrong, or the page may have moved. Use the
          navigation above, or start from one of these.
        </p>
        <div className="fault-actions">
          <Link className="primary-button" href="/">
            Back to home
          </Link>
          <Link className="text-link" href="/solutions">
            Explore solutions <span aria-hidden="true">→</span>
          </Link>
          <Link className="text-link" href="/tools/solar-calculator">
            Try the free calculator <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
