"use client";

import { useActionState } from "react";
import { setProjectCustomerAction } from "../actions";
import type { ActionState } from "@/features/workspace/schemas";

/** Moves a project to another customer, or back to the organization's own work. */
export function ProjectCustomerForm({
  siteId,
  customerId,
  customers,
}: {
  siteId: string;
  customerId: string | null;
  customers: readonly { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(setProjectCustomerAction, {});
  return (
    <form action={formAction} className="project-customer-form">
      <input type="hidden" name="siteId" value={siteId} />
      <label>
        Customer
        <select name="customerId" defaultValue={customerId ?? ""}>
          <option value="">No customer (your own project)</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>{customer.name}</option>
          ))}
        </select>
      </label>
      <button className="text-link" disabled={pending}>{pending ? "Saving..." : "Save customer"}</button>
      <span className={state.error ? "auth-error" : "ws-muted"} role="status">
        {state.error ?? (state.saved ? "Saved." : "")}
      </span>
    </form>
  );
}
