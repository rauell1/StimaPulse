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

interface MissingItem {
  name: string;
  label: string;
}

/**
 * A short, live list of what the surrounding form still needs, shown next
 * to its submit button so nobody has to discover required fields one
 * browser message at a time. Server validation is unchanged.
 */
export function MissingFields({ intro = "Still needed before you calculate:" }: { intro?: string }) {
  const anchor = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState<MissingItem[]>([]);

  useEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    const check = () => {
      const invalid = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea"))
        .filter((control) => control.type !== "hidden" && !control.disabled && !control.closest("[hidden]") && control.willValidate && !control.validity.valid);
      const seen = new Set<string>();
      const items: MissingItem[] = [];
      for (const control of invalid) {
        const label = fieldName(control);
        const name = control.name || label;
        if (!seen.has(name)) {
          seen.add(name);
          items.push({ name, label });
        }
      }
      setMissing((previous) => {
        const prevKey = previous.map((item) => `${item.name}:${item.label}`).join("\n");
        const nextKey = items.map((item) => `${item.name}:${item.label}`).join("\n");
        return prevKey === nextKey ? previous : items;
      });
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

  const focusControl = (name: string) => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    const target = form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${name}"]`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.focus();
    }
  };

  return (
    <div ref={anchor} className="missing-fields" aria-live="polite">
      {missing.length > 0 ? (
        <>
          <p>{intro}</p>
          <ul>
            {missing.map((item) => (
              <li key={item.name}>
                <button
                  type="button"
                  className="missing-field-link"
                  onClick={() => focusControl(item.name)}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="missing-fields-ready">Everything needed is filled in.</p>
      )}
    </div>
  );
}
