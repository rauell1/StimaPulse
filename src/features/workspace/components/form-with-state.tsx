"use client";

import { useActionState, useRef, useState, useEffect, type ReactNode } from "react";
import { FieldErrorsContext } from "./field-feedback";
import type { ActionState } from "@/features/workspace/schemas";

/**
 * Server-action form wired through useActionState. Children render the
 * fields and submit button and receive the pending flag; the action's
 * error (if any) is shown inline at the bottom of the form.
 */
export function FormWithState({
  action,
  className,
  children,
  successMessage = "Saved.",
  onSubmit,
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  className?: string;
  successMessage?: string;
  onSubmit?: () => void;
  children: (pending: boolean) => ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [nativeErrors, setNativeErrors] = useState<Record<string,string>>({});
  const [edited, setEdited] = useState<string[]>([]);
  const [state, formAction, pending] = useActionState<ActionState & { success?: string }, FormData>(
    async (previous, data) => {
      setNativeErrors({}); setEdited([]);
      const next = await action(previous, data);
      return next.error ? next : { ...next, success: successMessage };
    },
    {},
  );

  useEffect(() => {
    if (state.error && !pending) {
      const name = Object.keys(state.fieldErrors ?? {})[0];
      const control = name ? form.current?.elements.namedItem(name) : null;
      if (control instanceof HTMLElement && control.getAttribute("type") !== "hidden") control.focus();
    }
  }, [state,pending]);
  const errors = {...Object.fromEntries(Object.entries(state.fieldErrors ?? {}).filter(([name]) => !edited.includes(name))),...nativeErrors};
  return (
    <FieldErrorsContext.Provider value={errors}>
    <form ref={form} action={formAction} className={className} onSubmit={onSubmit}
      onInvalid={event => {
        const control = event.target as HTMLInputElement;
        // Preserve browser feedback on forms that have not adopted inline messages.
        if (control.closest("label")?.querySelector(".field-error")) event.preventDefault();
        setNativeErrors(previous => ({...previous,[control.name]: control.validity.valueMissing ? "Please fill in this field." : control.validationMessage}));
        queueMicrotask(() => form.current?.querySelector<HTMLElement>("input:invalid,select:invalid,textarea:invalid")?.focus());
      }}
      onInput={event => {
        const name = (event.target as HTMLInputElement).name;
        setEdited(previous => previous.includes(name) ? previous : [...previous,name]);
        setNativeErrors(previous => {const next={...previous};delete next[name];return next;});
      }}
    >
      {children(pending)}
      {state.error ? (
        <p className="auth-error settings-form-error" role="alert" aria-live="polite">
          {state.error}
        </p>
      ) : state.success && !pending ? <p className="auth-success" role="status">{state.success}</p> : null}
    </form>
    </FieldErrorsContext.Provider>
  );
}
