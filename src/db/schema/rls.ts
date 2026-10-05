import { sql, type SQL } from "drizzle-orm";
import { pgPolicy, type AnyPgColumn } from "drizzle-orm/pg-core";

/** The migration installs this nonrecursive, fixed-search-path membership helper. */
export function membershipCheck(organizationId: AnyPgColumn, write = false) {
  return sql`stimapulse_private.is_org_member(${organizationId}, ${sql.raw(write ? "true" : "false")})`;
}

export function tenantPolicies(name: string, organizationId: AnyPgColumn, extraRead?: SQL) {
  const read = extraRead ? sql`(${membershipCheck(organizationId)} OR (${extraRead}))` : membershipCheck(organizationId);
  const write = membershipCheck(organizationId, true);
  return [
    pgPolicy(`${name}_read`, { for: "select", to: "authenticated", using: read }),
    pgPolicy(`${name}_insert`, { for: "insert", to: "authenticated", withCheck: write }),
    pgPolicy(`${name}_update`, { for: "update", to: "authenticated", using: write, withCheck: write }),
    pgPolicy(`${name}_delete`, { for: "delete", to: "authenticated", using: write }),
  ];
}
