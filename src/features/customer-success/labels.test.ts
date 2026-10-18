import { describe, expect, it } from "vitest";
import { invitationStatusLabel, roleLabel, shortReference, ticketStatusLabel } from "./labels";

describe("customer success display labels", () => {
  it("shows roles as plain words", () => {
    expect(["owner", "admin", "member", "viewer"].map(roleLabel)).toEqual(["Owner", "Administrator", "Member", "Viewer"]);
  });

  it("maps invitation statuses and marks expired pending invitations", () => {
    const now = new Date("2026-01-02T00:00:00Z");
    expect(invitationStatusLabel("pending", "2026-01-03T00:00:00Z", now)).toBe("Waiting for reply");
    expect(invitationStatusLabel("pending", "2026-01-01T00:00:00Z", now)).toBe("Expired");
    expect(invitationStatusLabel("accepted", "2026-01-01T00:00:00Z", now)).toBe("Accepted");
    expect(invitationStatusLabel("revoked")).toBe("Cancelled");
  });

  it("maps ticket statuses and shortens references", () => {
    expect(["open", "in-progress", "resolved"].map(ticketStatusLabel)).toEqual(["Received", "In progress", "Resolved"]);
    expect(shortReference("0123456789abcdef")).toBe("01234567");
  });
});
