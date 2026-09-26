import "server-only";

const DEFAULT_ADMIN_EMAILS = "royokola3@gmail.com,info@rauell.systems";

export const SUPERADMIN_EMAILS: readonly string[] = (
  process.env.ADMIN_EMAILS ?? DEFAULT_ADMIN_EMAILS
)
  .split(",")
  .map((entry) => entry.trim().toLowerCase())
  .filter((entry) => entry.length > 0);

/** True only for an exact, case-insensitive match on the allowlist. */
export function isSuperAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  return SUPERADMIN_EMAILS.includes(email.trim().toLowerCase());
}
