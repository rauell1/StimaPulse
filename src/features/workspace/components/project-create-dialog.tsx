"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export function ProjectCreateDialog({ defaultOpen, children }: { defaultOpen: boolean; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { if (defaultOpen && !dialog.current?.open) dialog.current?.showModal(); }, [defaultOpen]);
  return <>
    <button type="button" className="primary-button" onClick={() => dialog.current?.showModal()}>New project</button>
    <dialog ref={dialog} className="workspace-dialog project-create-dialog" aria-labelledby={titleId}>
      <div className="workspace-dialog-inner">
        <div className="workspace-dialog-header">
          <div><h2 id={titleId}>Create a project</h2><p className="ws-muted">Start with a name and location. You can change the details later.</p></div>
          <button type="button" className="dialog-close" aria-label="Close create project" onClick={() => dialog.current?.close()}>×</button>
        </div>
        {children}
      </div>
    </dialog>
  </>;
}
