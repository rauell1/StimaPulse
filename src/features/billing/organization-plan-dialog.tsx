"use client";

import { useId, useRef, type ReactNode } from "react";

export function OrganizationPlanDialog({ organizationName, children }: { organizationName: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return <>
    <button type="button" className="btn-secondary" onClick={() => dialog.current?.showModal()}>Manage</button>
    <dialog className="organization-plan-dialog" ref={dialog} aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>Manage {organizationName}</h2>
        <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      {children}
    </dialog>
  </>;
}
