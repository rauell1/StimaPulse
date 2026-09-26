import "server-only";
import { isSuperAdmin } from "./admin";

/** True only for an exact, case-insensitive match on the allowlist. */
export function isCatalogAdmin(email: string | null | undefined): boolean {
  return isSuperAdmin(email);
}

export const CATALOG_ADMIN_EMAILS = ["royokola3@gmail.com"];
