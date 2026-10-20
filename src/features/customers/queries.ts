import "server-only";
import { and, asc, count, eq, ilike, isNull, max } from "drizzle-orm";
import { db } from "@/db";
import { customers, sites } from "@/db/schema";
import { customersReady } from "./availability";

/**
 * Read-side helpers for customers. Every query is scoped to the caller's
 * verified organization; pages pass `context.organization.id`, never input.
 */

export interface CustomerListItem {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  projectCount: number;
  /** Newest project activity, or when the customer was added. */
  lastActivityAt: Date;
}

export interface CustomerDetail {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  createdAt: Date;
}

const CUSTOMER_LIST_LIMIT = 200;

/** Escapes LIKE wildcards so a search is always a plain substring match. */
export function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

export async function listCustomers(
  organizationId: string,
  search?: string,
): Promise<CustomerListItem[]> {
  if (!(await customersReady())) return [];
  const term = search?.trim();
  const rows = await db()
    .select({
      id: customers.id,
      name: customers.name,
      contactName: customers.contactName,
      phone: customers.phone,
      email: customers.email,
      createdAt: customers.createdAt,
      projectCount: count(sites.id),
      lastProjectAt: max(sites.updatedAt),
    })
    .from(customers)
    .leftJoin(
      sites,
      and(
        eq(sites.customerId, customers.id),
        eq(sites.organizationId, organizationId),
        isNull(sites.deletedAt),
      ),
    )
    .where(and(
      eq(customers.organizationId, organizationId),
      isNull(customers.deletedAt),
      term ? ilike(customers.name, likePattern(term)) : undefined,
    ))
    .groupBy(customers.id)
    .orderBy(asc(customers.name))
    .limit(CUSTOMER_LIST_LIMIT);
  return rows.map(({ createdAt, lastProjectAt, ...row }) => ({
    ...row,
    lastActivityAt: lastProjectAt && lastProjectAt > createdAt ? lastProjectAt : createdAt,
  }));
}

/** The customers with the most recent activity first, for Home. */
export function recentCustomers(list: CustomerListItem[], limit: number): CustomerListItem[] {
  return [...list]
    .sort((a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime())
    .slice(0, limit);
}

export async function getCustomer(
  organizationId: string,
  customerId: string,
): Promise<CustomerDetail | null> {
  if (!(await customersReady())) return null;
  const rows = await db()
    .select({
      id: customers.id,
      name: customers.name,
      contactName: customers.contactName,
      phone: customers.phone,
      email: customers.email,
      notes: customers.notes,
      createdAt: customers.createdAt,
    })
    .from(customers)
    .where(and(
      eq(customers.id, customerId),
      eq(customers.organizationId, organizationId),
      isNull(customers.deletedAt),
    ))
    .limit(1);
  return rows[0] ?? null;
}

/** Names and ids for pickers (new project, move project). */
export async function listCustomerOptions(
  organizationId: string,
): Promise<{ id: string; name: string }[]> {
  if (!(await customersReady())) return [];
  return db()
    .select({ id: customers.id, name: customers.name })
    .from(customers)
    .where(and(eq(customers.organizationId, organizationId), isNull(customers.deletedAt)))
    .orderBy(asc(customers.name))
    .limit(CUSTOMER_LIST_LIMIT);
}
