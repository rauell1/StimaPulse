"use client";

import type { ButtonHTMLAttributes } from "react";

/**
 * A submit button that asks first, in plain words, what will happen. The
 * server action still checks access and records the audit event.
 */
export function ConfirmSubmitButton({ confirmMessage, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { confirmMessage: string }) {
  return (
    <button
      type="submit"
      {...props}
      onClick={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
        props.onClick?.(event);
      }}
    />
  );
}
