"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A <details> that opens itself when the page is opened at one of its ids,
 * so links like /workspace#quick-estimate land on open content in every
 * browser (Chromium already does this; Safari and Firefox do not).
 */
export function HashDetails({
  id,
  className,
  summary,
  children,
}: {
  id: string;
  className?: string;
  summary: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const open = () => {
      const target = window.location.hash.slice(1);
      if (!target || !ref.current) return;
      if (ref.current.id === target || ref.current.querySelector(`[id="${CSS.escape(target)}"]`)) {
        ref.current.open = true;
        ref.current.querySelector(`[id="${CSS.escape(target)}"]`)?.scrollIntoView({ block: "start" });
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return (
    <details ref={ref} id={id} className={className}>
      <summary>{summary}</summary>
      {children}
    </details>
  );
}
