import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell fault-page">
      <p className="eyebrow">
        <span /> Page not found
      </p>
      <h1>That page doesn&apos;t exist.</h1>
      <p className="fault-detail">
        The address may be wrong, or the page may have moved.
      </p>
      <div className="fault-actions">
        <Link className="primary-button" href="/">
          Back to home
        </Link>
        <Link className="text-link" href="/workspace">
          Open workspace
        </Link>
      </div>
    </main>
  );
}
