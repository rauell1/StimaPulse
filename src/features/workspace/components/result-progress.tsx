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
  if (resultHref) return <p role="status">Your results are ready. <a href={resultHref}>Open your report</a></p>;
  if (!active) return null;
  return (
    <section className="calc-progress ws-card" role="status" aria-live="polite">
      <div className="calc-progress-bar" aria-hidden="true"><span /></div>
      <h2>Calculating your system</h2>
      <p>This usually takes about two minutes. Your report opens here automatically when it is ready.</p>
      <p className="ws-muted">You can leave this page: the calculation keeps going. Later, open this project and choose <strong>3. Results</strong>.</p>
    </section>
  );
}
