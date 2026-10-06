"use client";

import { useEffect, useRef, useState } from "react";
import { assessmentDraftValueSchema, serializeAssessmentDraft, type AssessmentDraftValue } from "../assessment-draft";

type Status = "loading" | "idle" | "saving" | "saved" | "error" | "conflict";
export function useAssessmentDraft(key: string, value: AssessmentDraftValue, restore: (value: AssessmentDraftValue) => void, paused: boolean) {
  const serialized = serializeAssessmentDraft(value);
  const current = useRef(serialized);
  const restoreRef = useRef(restore);
  const [saved, setSaved] = useState(serialized);
  const revision = useRef(0);
  const lastAttempt = useRef("");
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const allowLeave = useRef(false);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("");
  const [tick, setTick] = useState(0);
  const dirty = ready && serialized !== saved;

  useEffect(() => { current.current = serialized; restoreRef.current = restore; }, [serialized,restore]);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/assessment-drafts?key=${encodeURIComponent(key)}`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
        if (!response.ok) throw new Error("Your saved draft could not be loaded. Keep this page open and retry.");
        const data = await response.json();
        if (!Number.isInteger(data.revision) || data.revision < 0) throw new Error("Your saved draft could not be loaded.");
        if (controller.signal.aborted) return;
        revision.current = data.revision;
        if (data.value) {
          const restored = assessmentDraftValueSchema.parse(data.value);
          setSaved(serializeAssessmentDraft(restored)); restoreRef.current(restored); setStatus("saved");
        } else setStatus("idle");
      } catch {
        if (controller.signal.aborted) return;
        setStatus("error"); setMessage("We couldn’t load your saved draft. Keep this page open and retry.");
      } finally { if (!controller.signal.aborted) setReady(true); }
    })();
    return () => { mounted.current = false; controller.abort(); };
  }, [key]);

  useEffect(() => {
    if (!ready || paused || !dirty || inFlight.current || status === "error" || status === "conflict") return;
    const timer = window.setTimeout(async () => {
      const snapshot = current.current;
      inFlight.current = true; lastAttempt.current = snapshot; setStatus("saving");
      try {
        const response = await fetch("/api/assessment-drafts", { method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, revision: revision.current, value: JSON.parse(snapshot) }), signal: AbortSignal.timeout(12000) });
        const data = await response.json();
        if (!mounted.current) return;
        if (!response.ok) {
          setStatus(response.status === 409 ? "conflict" : "error");
          setMessage(data.error ?? "Your draft couldn’t be saved. Keep this page open and retry."); return;
        }
        if (!Number.isInteger(data.revision) || data.revision !== revision.current + 1) throw new Error("Invalid acknowledgement");
        revision.current = data.revision; setSaved(snapshot); setStatus("saved");
      } catch {
        if (mounted.current) { setStatus("error"); setMessage("Your draft couldn’t be saved. Keep this page open and retry."); }
      } finally { inFlight.current = false; if (mounted.current) setTick(count => count + 1); }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [serialized, ready, paused, dirty, key, status, tick]);

  async function retry() {
    if (inFlight.current) return;
    try {
      const response = await fetch(`/api/assessment-drafts?key=${encodeURIComponent(key)}`, { cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("Unavailable");
      const data = await response.json();
      if (!mounted.current) return;
      if (!Number.isInteger(data.revision) || data.revision < 0) throw new Error("Invalid revision");
      const signature = data.value ? serializeAssessmentDraft(assessmentDraftValueSchema.parse(data.value)) : "";
      if (data.revision !== revision.current && signature !== lastAttempt.current && signature !== current.current) {
        setStatus("conflict"); setMessage("A newer draft is saved. Reload to review it before making more changes."); return;
      }
      revision.current = data.revision;
      if (data.value && (signature === lastAttempt.current || signature === current.current)) setSaved(signature);
      setStatus("idle"); setMessage(""); setTick(count => count + 1);
    } catch { if (mounted.current) { setStatus("error"); setMessage("Draft saving is still unavailable. Keep this page open and retry."); } }
  }

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { if (!allowLeave.current) { event.preventDefault(); event.returnValue = ""; } };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || allowLeave.current) return;
      const anchor = (event.target as Element)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin === location.origin && destination.pathname === location.pathname && destination.search === location.search) return;
      if (!window.confirm("Your latest changes aren’t saved yet. Leave this page anyway?")) { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    const submit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement;
      if (event.defaultPrevented || allowLeave.current || form.closest(".assessment-editor")) return;
      if (!window.confirm("Your latest changes aren’t saved yet. Leave this page anyway?")) { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    // The Navigation API can cancel same-document browser history traversal.
    const navigation = (window as Window & {navigation?: EventTarget}).navigation;
    const traverse = (event: Event) => {
      const historyEvent = event as Event & {navigationType?: string; destination?: {url: string}};
      if (historyEvent.navigationType !== "traverse" || !event.cancelable || allowLeave.current) return;
      const destination = historyEvent.destination ? new URL(historyEvent.destination.url) : null;
      if (destination?.pathname === location.pathname && destination?.search === location.search) return;
      if (!window.confirm("Your latest changes aren’t saved yet. Leave this page anyway?")) event.preventDefault();
    };
    window.addEventListener("beforeunload",beforeUnload); document.addEventListener("click",click,true);
    document.addEventListener("submit",submit,true); navigation?.addEventListener("navigate",traverse);
    return () => {
      window.removeEventListener("beforeunload",beforeUnload); document.removeEventListener("click",click,true);
      document.removeEventListener("submit",submit,true); navigation?.removeEventListener("navigate",traverse);
    };
  }, [dirty]);

  function reload() {
    if (!dirty || window.confirm("Reload the latest saved draft? This replaces your unsaved changes on this page.")) {
      allowLeave.current = true; window.location.reload();
    }
  }
  const label = status === "loading" ? "Loading your draft…" : status === "saving" ? "Saving draft…"
    : status === "error" || status === "conflict" ? message : dirty ? "Unsaved changes" : status === "saved" ? "Saved" : "Your draft saves as you work.";
  return { ready, dirty, label, retry, reload, hasError: status === "error", conflict: status === "conflict" };
}
