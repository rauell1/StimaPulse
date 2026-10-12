"use client";
import { useEffect, useState } from "react";
import { parseGovernedSizingCatalog } from "@/domain/sizing/catalog-governance";
import type { SizingCatalog } from "@/domain/sizing/catalog";
/** Switching markets must not show another market's private equipment or budget rates. */
export function useEquipmentCatalog(initial: SizingCatalog, region: string) {
  const [loaded, setLoaded] = useState<SizingCatalog | null>(null);
  const [failure, setFailure] = useState<{ region: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (initial.costBook.region === region) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/equipment/catalog?region=${encodeURIComponent(region)}`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
        if (!response.ok) throw new Error("Equipment specifications could not be loaded. Retry before calculating.");
        const catalog = parseGovernedSizingCatalog((await response.json()).catalog);
        if (catalog.costBook.region !== region) throw new Error("Equipment market did not match the assessment.");
        if (!controller.signal.aborted) { setLoaded(catalog); setFailure(null); }
      } catch {
        if (!controller.signal.aborted) setFailure({ region, message: "Equipment specifications could not be loaded. Retry before calculating." });
      }
    })();
    return () => controller.abort();
  }, [initial, region, attempt]);
  const catalog = initial.costBook.region === region ? initial : loaded?.costBook.region === region ? loaded : null;
  return { catalog, ready: catalog !== null, error: catalog ? null : failure?.region === region ? failure.message : null, retry: () => setAttempt(value => value + 1) };
}
