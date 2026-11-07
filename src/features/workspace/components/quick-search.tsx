"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface SearchItem {
  id: string;
  title: string;
  subtitle: string;
  category: "Design" | "Presets" | "Calculators" | "Management";
  href: string;
  keywords: string[];
}

const ITEMS: readonly SearchItem[] = [
  {
    id: "studio",
    title: "Design studio",
    subtitle: "Rooftop satellite drawing, solar & battery sizing, single-line diagram",
    category: "Design",
    href: "/workspace/studio",
    keywords: ["map", "roof", "satellite", "draw", "cad", "studio", "solar", "visual", "sld"],
  },
  {
    id: "quick-sizing",
    title: "Quick quote",
    subtitle: "Instant CapEx, equipment and payback from a monthly KPLC bill",
    category: "Design",
    href: "/workspace/quick-sizing",
    keywords: ["quick", "bill", "ballpark", "quote", "sizing", "estimate"],
  },
  {
    id: "plan",
    title: "Full assessment",
    subtitle: "8,760h hourly simulation, generator curves, bankable proposal",
    category: "Design",
    href: "/workspace/plan",
    keywords: ["full", "assessment", "simulation", "tou", "generator", "bankable", "details"],
  },
  {
    id: "decisions",
    title: "Quotes & Decisions",
    subtitle: "Compare scenarios, invite suppliers, and rank equipment RFQ quotes",
    category: "Management",
    href: "/workspace/decisions",
    keywords: ["quotes", "rfq", "suppliers", "tender", "compare", "decisions", "procurement"],
  },
  {
    id: "tpl-hospital",
    title: "50 kW Hospital Preset",
    subtitle: "24/7 cold chain, daytime surgical suite, 6h battery + gen",
    category: "Presets",
    href: "/workspace/studio?template=hospital-50kw",
    keywords: ["hospital", "clinic", "healthcare", "preset", "template", "generator"],
  },
  {
    id: "tpl-tea",
    title: "100 kW Tea Factory Preset",
    subtitle: "Motor load peak-shaving against KPLC evening TOU rates",
    category: "Presets",
    href: "/workspace/studio?template=tea-factory-100kw",
    keywords: ["tea", "factory", "manufacturing", "motor", "tou", "preset"],
  },
  {
    id: "tpl-school",
    title: "20 kW School Grid-Tied Preset",
    subtitle: "Daytime classrooms and computer labs, zero battery CapEx",
    category: "Presets",
    href: "/workspace/studio?template=school-20kw",
    keywords: ["school", "education", "campus", "grid-tied", "daytime"],
  },
  {
    id: "tpl-petrol",
    title: "15 kW Petrol Station & Mart",
    subtitle: "24/7 forecourt lighting, beverage chillers, EV charging bays",
    category: "Presets",
    href: "/workspace/studio?template=petrol-station-15kw",
    keywords: ["petrol", "station", "fuel", "canopy", "ev", "mart", "retail"],
  },
  {
    id: "microinverters",
    title: "Microinverter Sizing",
    subtitle: "Enphase / Hoymiles commercial string matching",
    category: "Calculators",
    href: "/workspace/microinverters",
    keywords: ["microinverter", "calculator", "enphase", "hoymiles", "module"],
  },
  {
    id: "water",
    title: "Solar Water Pumping",
    subtitle: "Borehole & surface pump head, flow rate, and PV sizing",
    category: "Calculators",
    href: "/workspace/water",
    keywords: ["water", "pump", "borehole", "irrigation", "agriculture"],
  },
  {
    id: "projects",
    title: "Projects & Scenarios",
    subtitle: "View, filter and compare all client project sites",
    category: "Management",
    href: "/workspace/projects",
    keywords: ["projects", "sites", "scenarios", "saved", "list"],
  },
  {
    id: "customers",
    title: "Customers Directory",
    subtitle: "Manage client organizations, contacts and rollups",
    category: "Management",
    href: "/workspace/customers",
    keywords: ["customers", "clients", "directory", "companies"],
  },
  {
    id: "equipment",
    title: "Equipment Catalogue",
    subtitle: "Kenya distributor pricing for tier-1 panels, inverters, storage",
    category: "Management",
    href: "/workspace/equipment",
    keywords: ["equipment", "catalog", "panels", "inverters", "batteries", "pricing"],
  },
];

export function WorkspaceQuickSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  // Every opening starts from an empty search with the first result selected.
  const openPalette = useCallback(() => {
    setQuery("");
    setSelectedIndex(0);
    setOpen(true);
  }, []);

  // Keyboard shortcut listener (Ctrl+K or Cmd+K)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) setOpen(false);
        else openPalette();
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, openPalette]);

  // Focus input on open
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Filter items based on query
  const filtered = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return ITEMS;
    return ITEMS.filter((item) => {
      if (item.title.toLowerCase().includes(clean)) return true;
      if (item.subtitle.toLowerCase().includes(clean)) return true;
      return item.keywords.some((k) => k.includes(clean));
    });
  }, [query]);

  // Handle arrow key navigation and Enter
  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1 < filtered.length ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : filtered.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[selectedIndex];
      if (target) {
        setOpen(false);
        router.push(target.href);
      }
    }
  };

  const handleSelect = (item: SearchItem) => {
    setOpen(false);
    router.push(item.href);
  };

  return (
    <>
      <button
        type="button"
        className="ws-quick-search-trigger"
        onClick={openPalette}
        aria-label="Quick search and jump to tools"
        title="Quick search (Ctrl+K)"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <span className="ws-quick-search-label">Quick jump...</span>
        <kbd className="ws-quick-search-kbd">⌘K</kbd>
      </button>

      {open && (
        <div className="ws-quick-search-overlay" onClick={() => setOpen(false)}>
          <div
            className="ws-quick-search-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Quick jump palette"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ws-quick-search-input-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Type a tool, preset, calculator or destination..."
                className="ws-quick-search-input"
              />
              <span className="ws-quick-search-esc" onClick={() => setOpen(false)}>ESC</span>
            </div>

            <div className="ws-quick-search-results">
              {filtered.length === 0 ? (
                <p className="ws-quick-search-empty">No matching tools or presets found.</p>
              ) : (
                <ul className="ws-quick-search-list" role="listbox">
                  {filtered.map((item, idx) => {
                    const isSelected = idx === selectedIndex;
                    return (
                      <li
                        key={item.id}
                        role="option"
                        aria-selected={isSelected}
                        className={`ws-quick-search-item${isSelected ? " is-selected" : ""}`}
                        onClick={() => handleSelect(item)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                      >
                        <div className="ws-quick-search-item-info">
                          <span className="ws-quick-search-item-title">{item.title}</span>
                          <span className="ws-quick-search-item-sub">{item.subtitle}</span>
                        </div>
                        <span className="ws-quick-search-item-cat">{item.category}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="ws-quick-search-footer">
              <span>Use <kbd>↑</kbd> <kbd>↓</kbd> to navigate</span>
              <span><kbd>↵</kbd> to select</span>
              <span><kbd>ESC</kbd> to dismiss</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
