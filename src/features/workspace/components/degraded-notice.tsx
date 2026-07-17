export function DegradedNotice() {
  return (
    <main className="ws-empty" role="alert">
      <h2>The database is unreachable right now.</h2>
      <p className="ws-muted">
        Your saved data is safe - this is a connection problem, not data
        loss. It is often a brief network blip; reload in a few seconds.
      </p>
    </main>
  );
}
