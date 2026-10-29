import Link from "next/link";

export interface ToolbarItem {
  label: string;
  href: string;
  /** Marks a Pro-only item before the click; it links to the plan page. */
  pro?: boolean;
  download?: boolean;
  /** Same-page link that should not scroll (for example opening the assistant). */
  scroll?: boolean;
}

/**
 * One primary action and everything else in a "More" menu, shared by the
 * report and the proposal so both pages work the same way.
 */
export function DocumentToolbar({
  primary,
  secondary,
  items,
  extra,
}: {
  /** A link, or a ready-made control such as a share button. */
  primary: { label: string; href: string } | React.ReactElement;
  /** Secondary action next to the primary action (for example WhatsApp share). */
  secondary?: React.ReactNode;
  items: ToolbarItem[];
  /** Client controls (for example Print) placed at the end of the menu. */
  extra?: React.ReactNode;
}) {
  return (
    <div className="doc-toolbar no-print">
      {"href" in primary && "label" in primary ? <Link className="primary-button" href={primary.href}>{primary.label}</Link> : primary}
      {secondary}
      <details className="doc-more">
        <summary className="secondary-button">More</summary>
        <ul className="doc-more-menu">
          {items.map((item) => (
            <li key={item.label}>
              {item.download ? (
                <a href={item.href} download>{item.label}</a>
              ) : (
                <Link href={item.href} scroll={item.scroll}>
                  {item.label}
                  {item.pro ? <span className="pro-badge">Pro</span> : null}
                </Link>
              )}
            </li>
          ))}
          {extra ? <li>{extra}</li> : null}
        </ul>
      </details>
    </div>
  );
}
