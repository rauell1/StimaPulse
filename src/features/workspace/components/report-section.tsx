"use client";

import { useEffect } from "react";

/**
 * A report section that can be folded. Sections render open (desktop, print
 * and no-JS readers see everything); on phones they start folded so the
 * summary at the top is what people see first.
 */
export function ReportSection({
  title,
  className,
  defaultOpen = true,
  collapsible,
  children,
}: {
  title: string;
  className?: string;
  defaultOpen?: boolean;
  collapsible?: boolean;
  children: React.ReactNode;
}) {
  const isCollapsible = collapsible ?? !defaultOpen;
  if (!isCollapsible) {
    return (
      <section className={`report-section${className ? ` ${className}` : ""}`}>
        <h2>{title}</h2>
        <div className="report-section-body">{children}</div>
      </section>
    );
  }
  return (
    <details className={`report-section${className ? ` ${className}` : ""}`} open={defaultOpen}>
      <summary><h2>{title}</h2></summary>
      <div className="report-section-body">{children}</div>
    </details>
  );
}

/** Folds every report section once on narrow screens. */
export function FoldSectionsOnPhone({ maxWidth = 700 }: { maxWidth?: number }) {
  useEffect(() => {
    if (!window.matchMedia(`(max-width: ${maxWidth}px)`).matches) return;
    document.querySelectorAll<HTMLDetailsElement>("details.report-section[open]").forEach((section) => section.removeAttribute("open"));
  }, [maxWidth]);
  return null;
}
