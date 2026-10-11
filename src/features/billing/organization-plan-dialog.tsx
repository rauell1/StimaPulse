"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import type { PlanTier } from "@/lib/billing/plans";
import { PaymentFields } from "./payment-fields";

export function OrganizationPlanDialog({ organizationName, children }: { organizationName: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return <>
    <button type="button" className="btn-secondary" onClick={() => dialog.current?.showModal()}>Manage</button>
    <dialog className="organization-plan-dialog" ref={dialog} aria-labelledby={titleId} style={{ width: "min(36rem, calc(100vw - 2rem))", maxHeight: "85dvh", overflowY: "auto", padding: "1.25rem", border: "1px solid var(--line)", borderRadius: 12, background: "var(--surface)", color: "var(--fg)" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
        <h2 id={titleId}>Manage {organizationName}</h2>
        <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      {children}
    </dialog>
  </>;
}

export function PlanPaymentEditor({ defaultTier, expiry }: { defaultTier: PlanTier; expiry: string }) {
  const [tier, setTier] = useState(defaultTier);
  return <>
    <label>Plan<select name="planTier" value={tier} onChange={event => setTier(event.target.value as PlanTier)}>
      <option value="free">Free</option><option value="pro">Pro</option>
    </select></label>
    {tier === "pro" ? <PaymentFields expiry={expiry} /> : <><input type="hidden" name="expiresAt" value="" /><p>Free requires no payment or expiry. Saved projects and results are retained.</p></>}
  </>;
}
