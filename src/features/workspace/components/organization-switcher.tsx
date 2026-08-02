import { switchOrganizationAction } from "../organization-actions";

interface OrganizationSwitcherProps {
  activeId: string;
  organizations: { id: string; name: string }[];
}

export function OrganizationSwitcher({
  activeId,
  organizations,
}: OrganizationSwitcherProps) {
  if (organizations.length < 2) return null;
  return (
    <form action={switchOrganizationAction} className="organization-switcher">
      <label>
        <span className="sr-only">Active organization</span>
        <select name="organizationId" defaultValue={activeId}>
          {organizations.map((organization) => (
            <option key={organization.id} value={organization.id}>
              {organization.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit">Switch</button>
    </form>
  );
}
