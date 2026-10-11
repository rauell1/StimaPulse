import "server-only";
import { configuredAdminEmails, configuredEnterpriseUserIds } from "@/lib/config/runtime";

/** Call only with a server-authenticated identity, never form/profile input. */
export function hasPermanentEnterpriseAccess(user: { id?: string; email?: string | null; emailVerified?: boolean } | null | undefined): boolean {
  return user?.emailVerified === true && !!user.id
    && configuredEnterpriseUserIds().includes(user.id)
    && configuredAdminEmails(process.env, "").includes(user.email?.trim().toLowerCase() ?? "");
}
