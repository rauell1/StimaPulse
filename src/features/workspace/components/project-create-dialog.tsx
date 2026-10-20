"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export function ProjectCreateDialog({
  defaultOpen,
  children,
  buttonLabel = "New project",
  buttonClassName = "primary-button",
  title = "Create a project",
  description = "Start with a name and location. You can change the details later.",
}: {
  defaultOpen: boolean;
  children: ReactNode;
  buttonLabel?: string;
  buttonClassName?: string;
  title?: string;
  description?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { if (defaultOpen && !dialog.current?.open) dialog.current?.showModal(); }, [defaultOpen]);
  return <>
    <button type="button" className={buttonClassName} onClick={() => dialog.current?.showModal()}>{buttonLabel}</button>
    <dialog ref={dialog} className="workspace-dialog project-create-dialog" aria-labelledby={titleId}>
      <div className="workspace-dialog-inner">
        <div className="workspace-dialog-header">
          <div><h2 id={titleId}>{title}</h2><p className="ws-muted">{description}</p></div>
          <button type="button" className="dialog-close" aria-label={`Close ${title.toLowerCase()}`} onClick={() => dialog.current?.close()}>×</button>
        </div>
        {children}
      </div>
    </dialog>
  </>;
}
