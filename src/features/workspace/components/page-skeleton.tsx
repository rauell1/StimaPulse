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

/**
 * A whole workspace page while it loads: the shared page header, then
 * blocks in the order that page shows them.
 */
export function PageSkeleton({ label, stepper = false, tabs = 0, stats = 0, rows = 0, cards = 1 }: {
  label: string;
  /** The project step bar (1. Project … 5. Quotes and costs). */
  stepper?: boolean;
  tabs?: number;
  stats?: number;
  rows?: number;
  cards?: number;
}) {
  const blocks = (count: number, className: string) => Array.from({ length: count }, (_, index) => <div className={`ws-skeleton-block ${className}`} key={index} />);
  return (
    <main className="ws-loading" aria-busy="true">
      <p className="sr-only" role="status">{label}</p>
      <div className="ws-skeleton" aria-hidden="true">
        <div className="ws-header ws-skeleton-header">
          <div className="ws-skeleton-block ws-skeleton-eyebrow" />
          <div className="ws-skeleton-block ws-skeleton-title" />
          <div className="ws-skeleton-block ws-skeleton-line" />
        </div>
        {stepper && <div className="ws-skeleton-block ws-skeleton-stepper" />}
        {tabs > 0 && <div className="ws-skeleton-tabs">{blocks(tabs, "ws-skeleton-pill")}</div>}
        {stats > 0 && <div className="ws-skeleton-row">{blocks(stats, "ws-skeleton-stat")}</div>}
        {rows > 0 && <div className="ws-skeleton-list">{blocks(rows, "ws-skeleton-list-row")}</div>}
        {blocks(cards, "ws-skeleton-card")}
      </div>
    </main>
  );
}
