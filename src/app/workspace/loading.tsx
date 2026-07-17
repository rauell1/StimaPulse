export default function WorkspaceLoading() {
  return (
    <main className="ws-loading" aria-busy="true" aria-live="polite">
      <p className="eyebrow">
        <span /> Loading your workspace…
      </p>
    </main>
  );
}
