import type { OrganizationRole } from "@/db/schema";

export interface WorkspaceOrganization {
  id: string;
  name: string;
  role: OrganizationRole;
}

export function selectWorkspaceOrganization(
  organizations: WorkspaceOrganization[],
  selectedOrganizationId?: string,
): WorkspaceOrganization | null {
  return (
    organizations.find(({ id }) => id === selectedOrganizationId) ??
    organizations[0] ??
    null
  );
}
