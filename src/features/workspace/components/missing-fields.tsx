"use client";

import { useEffect, useRef, useState } from "react";

/** Name shown for a required control that is still empty or invalid. */
function fieldName(control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): string {
  const explicit = control.dataset.missingLabel;
  if (explicit) return explicit;
  const label = control.closest("label");
  const text = (label?.querySelector("span")?.textContent ?? label?.childNodes[0]?.textContent ?? control.name).trim();
  return text || control.name;
}

/**
 * A short, live list of what the surrounding form still needs, shown next
 * to its submit button so nobody has to discover required fields one
 * browser message at a time. Server validation is unchanged.
 */
export function MissingFields({ intro = "Still needed before you calculate:" }: { intro?: string }) {
  const anchor = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState<string[]>([]);

  useEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    const check = () => {
      const invalid = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea"))
        .filter((control) => control.type !== "hidden" && !control.disabled && !control.closest("[hidden]") && !control.checkValidity());
      const next = [...new Set(invalid.map(fieldName))];
      setMissing((previous) => (previous.join("\n") === next.join("\n") ? previous : next));
    };
    check();
    form.addEventListener("input", check);
    form.addEventListener("change", check);
    // Fields can appear or disappear (for example switching price source).
    const observer = new MutationObserver(check);
    observer.observe(form, { childList: true, subtree: true });
    return () => {
      form.removeEventListener("input", check);
      form.removeEventListener("change", check);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={anchor} className="missing-fields" aria-live="polite">
      {missing.length > 0 ? (
        <>
          <p>{intro}</p>
          <ul>{missing.map((name) => <li key={name}>{name}</li>)}</ul>
        </>
      ) : (
        <p className="missing-fields-ready">Everything needed is filled in.</p>
      )}
    </div>
  );
}
