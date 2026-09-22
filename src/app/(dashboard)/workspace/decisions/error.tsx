"use client";

import { useEffect } from "react";

export default function DecisionsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("DecisionsPage Error:", error);
  }, [error]);

  return (
    <section className="settings-card workspace-error" role="alert" aria-labelledby="delivery-error-title">
      <p className="eyebrow"><span /> Delivery workspace</p>
      <h2 id="delivery-error-title">This section could not be loaded.</h2>
      <p>
        Your saved work has not been changed. Try again, and contact support
        with the reference below if the problem continues.
      </p>
      {error.digest && <p className="workspace-error-reference">Reference: {error.digest}</p>}
      <button type="button" onClick={reset} className="primary-button">
        Try again
      </button>
    </section>
  );
}
