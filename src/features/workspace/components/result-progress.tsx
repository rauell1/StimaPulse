"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function ResultProgress({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener("visibilitychange",refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange",refresh); };
  }, [active,router]);
  return active ? <p role="status">We’re preparing your results. This page updates automatically. If the calculation is interrupted, we’ll show a retry message rather than leave it waiting.</p> : null;
}
