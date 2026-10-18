// Plain display labels for stored team and support values. Stored values are unchanged.
const ROLE_LABELS: Record<string, string> = { owner: "Owner", admin: "Administrator", member: "Member", viewer: "Viewer" };
const INVITATION_STATUS_LABELS: Record<string, string> = { pending: "Waiting for reply", accepted: "Accepted", revoked: "Cancelled" };
const TICKET_STATUS_LABELS: Record<string, string> = { open: "Received", "in-progress": "In progress", resolved: "Resolved" };

function fallback(value: string) {
  const text = value.replace(/[-_]+/g, " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Unknown";
}

export const roleLabel = (role: unknown) => ROLE_LABELS[String(role)] ?? fallback(String(role ?? ""));

export function invitationStatusLabel(status: unknown, expiresAt?: unknown, now = new Date()) {
  const value = String(status ?? "");
  if (value === "pending" && expiresAt && new Date(String(expiresAt)) <= now) return "Expired";
  return INVITATION_STATUS_LABELS[value] ?? fallback(value);
}

export const ticketStatusLabel = (status: unknown) => TICKET_STATUS_LABELS[String(status)] ?? fallback(String(status ?? ""));

/** Short reference for display; the full value stays available in a title attribute. */
export const shortReference = (id: unknown) => String(id ?? "").slice(0, 8);
