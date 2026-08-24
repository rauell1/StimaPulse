import "server-only";

/**
 * Who may read and write the sizing catalog through the admin dashboard.
 *
 * The allowlist lives in one place so the page guard, the server actions,
 * and the navigation link can never drift apart. Set
 * CATALOG_ADMIN_EMAILS (comma separated) to override the built-in default
 * without a code change.
 */
const DEFAULT_CATALOG_ADMIN_EMAILS = "royokola3@gmail.com";

export const CATALOG_ADMIN_EMAILS: readonly string[] = (
  process.env.CATALOG_ADMIN_EMAILS ?? DEFAULT_CATALOG_ADMIN_EMAILS
)
  .split(",")
  .map((entry) => entry.trim().toLowerCase())
  .filter((entry) => entry.length > 0);

/** True only for an exact, case-insensitive match on the allowlist. */
export function isCatalogAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  return CATALOG_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}
