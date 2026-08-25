import { describe, expect, it } from "vitest";
import type { OrganizationRole } from "@/db/schema";
import { selectWorkspaceOrganization } from "./workspace-context";

import type { WorkspaceOrganization } from "./workspace-context";

const organizations: WorkspaceOrganization[] = [
  { id: "first", name: "First", role: "owner", planTier: "free", planExpiresAt: null },
  { id: "second", name: "Second", role: "member", planTier: "free", planExpiresAt: null },
];

describe("workspace organization selection", () => {
  it("selects a verified membership requested by cookie", () => {
    expect(selectWorkspaceOrganization(organizations, "second")?.id).toBe("second");
  });

  it("falls back to the first verified membership for an unknown cookie", () => {
    expect(selectWorkspaceOrganization(organizations, "other")?.id).toBe("first");
  });

  it("returns null when the user has no memberships", () => {
    expect(selectWorkspaceOrganization([], "second")).toBeNull();
  });
});
