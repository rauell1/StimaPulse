"use client";

/**
 * Last-resort boundary when the root layout itself fails. Must render its
 * own <html> and <body>; styles are inlined because globals.css may not
 * have loaded.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#f5f4ed",
          color: "#13241f",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <main style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ marginBottom: 8 }}>StimaPulse hit a problem.</h1>
          <p style={{ color: "#64736d" }}>
            Please try again.
            {digest ? ` Reference: ${digest}` : ""}
          </p>
          <button
            onClick={() => retry()}
            style={{
              marginTop: 16,
              padding: "12px 20px",
              borderRadius: 7,
              border: 0,
              background: "#d9f95f",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
