"use client";

import { useActionState, type ReactNode } from "react";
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
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  className?: string;
  children: (pending: boolean) => ReactNode;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    action,
    {},
  );

  return (
    <form action={formAction} className={className}>
      {children(pending)}
      {state.error ? (
        <p className="auth-error settings-form-error" role="alert" aria-live="polite">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
