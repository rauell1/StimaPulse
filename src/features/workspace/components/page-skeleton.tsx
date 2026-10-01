/**
 * Placeholder blocks shaped like the content that is loading, so pages
 * keep their layout while data arrives instead of showing a single line
 * of "Loading..." text.
 */
export function SkeletonCards({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <section className="ws-skeleton" aria-busy="true" aria-label={label}>
      <p className="sr-only" role="status">{label}</p>
      <div className="ws-skeleton-row" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <div className="ws-skeleton-block ws-skeleton-stat" key={index} />
        ))}
      </div>
      <div className="ws-skeleton-block ws-skeleton-card" aria-hidden="true" />
      <div className="ws-skeleton-block ws-skeleton-card" aria-hidden="true" />
    </section>
  );
}
