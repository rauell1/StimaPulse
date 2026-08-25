import type { OrganizationRole } from "@/db/schema";

export interface WorkspaceOrganization {
  id: string;
  name: string;
  role: OrganizationRole;
  planTier: string;
  planExpiresAt: Date | null;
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
