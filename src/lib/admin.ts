import "server-only";
import { configuredAdminEmails } from "@/lib/config/runtime";

export const SUPERADMIN_EMAILS: readonly string[] = configuredAdminEmails();

/** True only for an exact, case-insensitive match on the allowlist. */
export function isSuperAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  return SUPERADMIN_EMAILS.includes(email.trim().toLowerCase());
}
