"use client";

import { useActionState } from "react";
import { createCustomerAction, deleteCustomerAction, updateCustomerAction } from "../actions";
import type { ActionState } from "@/features/workspace/schemas";

interface CustomerValues {
  id?: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
}

/** Adds a customer, or edits one when `customer` is given. Only the name is required. */
export function CustomerForm({ customer }: { customer?: CustomerValues }) {
  const editing = Boolean(customer?.id);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    editing ? updateCustomerAction : createCustomerAction,
    {},
  );
  return (
    <form action={formAction} className="wizard-form customer-form">
      {editing && <input type="hidden" name="customerId" value={customer?.id} />}
      <div className="wizard-fields">
        <label>
          Customer name
          <input name="name" defaultValue={customer?.name ?? ""} required maxLength={200} placeholder="e.g. Acme Dairies Ltd" autoFocus={!editing} />
        </label>
        <div className="customer-form-pair">
          <label>
            Contact person <span className="ws-muted">(optional)</span>
            <input name="contactName" defaultValue={customer?.contactName ?? ""} maxLength={200} autoComplete="off" />
          </label>
          <label>
            Phone <span className="ws-muted">(optional)</span>
            <input name="phone" type="tel" defaultValue={customer?.phone ?? ""} maxLength={40} autoComplete="off" />
          </label>
        </div>
        <label>
          Email <span className="ws-muted">(optional)</span>
          <input name="email" type="email" defaultValue={customer?.email ?? ""} maxLength={254} autoComplete="off" />
        </label>
        <label>
          Notes <span className="ws-muted">(optional)</span>
          <textarea name="notes" defaultValue={customer?.notes ?? ""} maxLength={2000} rows={3} />
        </label>
      </div>
      {state.error && <p className="auth-error" role="alert">{state.error}</p>}
      {state.saved && <p className="ws-muted" role="status">Saved.</p>}
      <div className="wizard-actions">
        <button type="submit" className="primary-button" disabled={pending} aria-busy={pending}>
          {pending ? "Saving..." : editing ? "Save details" : "Add customer"}
        </button>
      </div>
    </form>
  );
}

export function CustomerDeleteButton({ customerId }: { customerId: string }) {
  const [state, remove, pending] = useActionState<ActionState, FormData>(deleteCustomerAction, {});
  return (
    <form
      action={remove}
      onSubmit={(e) => {
        if (!window.confirm("Remove this customer? Their projects stay in Projects, without a customer.")) e.preventDefault();
      }}
      className="inline-delete-form"
    >
      <input type="hidden" name="customerId" value={customerId} />
      <button className="text-link site-delete-link" type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Removing…" : "Remove customer"}
      </button>
      {state.error && <p className="auth-error" role="alert">{state.error}</p>}
    </form>
  );
}
