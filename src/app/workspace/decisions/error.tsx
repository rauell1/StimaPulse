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
    <div className="settings-card">
      <h2>Something went wrong in Delivery</h2>
      <p>Error: {error.message}</p>
      {error.digest && <p>Digest: {error.digest}</p>}
      <pre style={{ whiteSpace: "pre-wrap", background: "#f5f5f5", padding: "1rem", marginTop: "1rem" }}>
        {error.stack}
      </pre>
      <button onClick={() => reset()} className="primary-button" style={{ marginTop: "1rem" }}>
        Try again
      </button>
    </div>
  );
}
