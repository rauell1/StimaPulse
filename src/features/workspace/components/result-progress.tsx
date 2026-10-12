"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function ResultProgress({ active, resultHref }: { active: boolean; resultHref?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (resultHref) { router.replace(resultHref); return; }
    if (!active) return;
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener("visibilitychange",refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange",refresh); };
  }, [active, resultHref, router]);
  if (resultHref) return <p role="status">Your results are ready. <a href={resultHref}>Open results</a></p>;
  return active ? <p role="status">We’re calculating your system. Your results open automatically when ready. You can leave this page; the calculation continues and is available from your project.</p> : null;
}
