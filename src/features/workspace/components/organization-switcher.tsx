"use client";

import { switchOrganizationAction } from "../organization-actions";

interface OrganizationSwitcherProps {
  activeId: string;
  organizations: { id: string; name: string }[];
}

/**
 * Switches as soon as an organization is picked. The submit button stays
 * in a <noscript> fallback so switching still works before hydration.
 */
export function OrganizationSwitcher({
  activeId,
  organizations,
}: OrganizationSwitcherProps) {
  if (organizations.length < 2) return null;
  return (
    <form action={switchOrganizationAction} className="organization-switcher">
      <label>
        <span className="sr-only">Active organization</span>
        <select
          name="organizationId"
          defaultValue={activeId}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          {organizations.map((organization) => (
            <option key={organization.id} value={organization.id}>
              {organization.name}
            </option>
          ))}
        </select>
      </label>
      <noscript>
        <button type="submit">Switch</button>
      </noscript>
    </form>
  );
}
