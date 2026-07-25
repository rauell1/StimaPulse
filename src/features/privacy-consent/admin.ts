import "server-only";

/**
 * The advanced compliance console is an operational tool, not an end-user
 * preference screen. Keep its allowlist server-side so it cannot be enabled by
 * changing browser state.
 */
export function isPrivacyAdminEmail(
  email: string | null | undefined,
): boolean {
  if (!email) return false;

  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return adminEmails.includes(email.trim().toLowerCase());
}
