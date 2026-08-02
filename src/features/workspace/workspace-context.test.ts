import { describe, expect, it } from "vitest";
import type { OrganizationRole } from "@/db/schema";
import { selectWorkspaceOrganization } from "./workspace-context";

const organizations: Array<{ id: string; name: string; role: OrganizationRole }> = [
  { id: "first", name: "First", role: "owner" },
  { id: "second", name: "Second", role: "member" },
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
