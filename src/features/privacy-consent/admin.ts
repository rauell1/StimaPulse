import "server-only";
import { configuredAdminEmails } from "@/lib/config/runtime";

/**
 * The advanced compliance console is an operational tool, not an end-user
 * preference screen. Keep its allowlist server-side so it cannot be enabled by
 * changing browser state.
 */
export function isPrivacyAdminEmail(
  email: string | null | undefined,
): boolean {
  if (!email) return false;

  return configuredAdminEmails(process.env, "").includes(email.trim().toLowerCase());
}
