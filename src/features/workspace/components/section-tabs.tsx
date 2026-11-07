"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * Shows one section of a long assessment step at a time, behind a row of
 * plain tabs, instead of a stack of collapsed "drop-downs".
 *
 * The sections are the step's own elements marked `data-section="<index>"`
 * (a <details> or any block). Nothing moves in the tree, so every input keeps
 * its state; inactive sections are only hidden. Without JavaScript the
 * <details> sections still open and close on their own.
 */
export function SectionTabs({ label, sections, children }: { label: string; sections: readonly string[]; children: ReactNode }) {
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  // Re-applied after every render: React may reset a <details> open prop.
  useEffect(() => {
    root.current?.querySelectorAll<HTMLElement>("[data-section]").forEach(element => {
      const index = Number(element.dataset.section);
      const current = index === active;
      element.hidden = !current;
      element.id = `${id}-panel-${index}`;
      element.setAttribute("role", "tabpanel");
      element.setAttribute("aria-labelledby", `${id}-tab-${index}`);
      if (element instanceof HTMLDetailsElement && current) element.open = true;
    });
  });

  return (
    <div className="section-tabs" ref={root}>
      <div className="section-tabs-list" role="tablist" aria-label={label}>
        {sections.map((title, index) => (
          <button
            key={title}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={index === active}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={event => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              const next = (active + (event.key === "ArrowRight" ? 1 : sections.length - 1)) % sections.length;
              setActive(next);
              document.getElementById(`${id}-tab-${next}`)?.focus();
            }}
          >
            <span className="section-tabs-number" aria-hidden="true">{index + 1}</span>
            {title}
          </button>
        ))}
      </div>
      {children}
      {active < sections.length - 1 && (
        <p className="section-tabs-next">
          <button type="button" className="text-link" onClick={() => setActive(active + 1)}>Next section: {sections[active + 1]} →</button>
        </p>
      )}
    </div>
  );
}
