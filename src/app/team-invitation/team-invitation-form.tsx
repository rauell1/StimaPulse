"use client";
import { LegalAcceptanceCard } from "@/features/legal/acceptance-card";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PlanForm } from "@/features/billing/plan-form";
import { acceptTeamAction } from "@/features/customer-success/actions";
export function TeamInvitationForm({ verified }: { verified: boolean }) {
  const [token, setToken] = useState("");
  useEffect(() => {
    let frame = 0;
    const publish = (value: string) => { frame = requestAnimationFrame(() => setToken(value)); };
    const incoming = window.location.hash.slice(1);
    try {
      const saved = JSON.parse(sessionStorage.getItem("stimapulse-team-invitation") || "null") as { token?: string; expires?: number } | null;
      const candidate = incoming || (saved?.expires && saved.expires > Date.now() ? saved.token : "") || "";
      if (/^[a-f0-9]{64}$/.test(candidate)) { publish(candidate); sessionStorage.setItem("stimapulse-team-invitation", JSON.stringify({ token: candidate, expires: saved?.token === candidate ? saved.expires : Date.now()+7*86400000 })); }
      else sessionStorage.removeItem("stimapulse-team-invitation");
    } catch { if (/^[a-f0-9]{64}$/.test(incoming)) publish(incoming); }
    if (incoming) history.replaceState(null, "", window.location.pathname);
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!token) return <p>Open the complete invitation link from your email.</p>;
  return verified ? <><LegalAcceptanceCard /><PlanForm action={acceptTeamAction} label="Accept invitation"><input type="hidden" name="token" value={token} /></PlanForm></> : <p><Link href="/auth/sign-in?next=%2Fteam-invitation">Sign in with the invited email</Link>. Verify your email first if it has not been confirmed.</p>;
}
