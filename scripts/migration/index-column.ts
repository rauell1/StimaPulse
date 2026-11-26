/**
 * One index key column in a form both sides of the schema check agree on.
 * Drizzle's snapshot writes an expression column as `lower("name")`;
 * Postgres's pg_get_indexdef gives `lower(name)`, and plain columns may come
 * back quoted. Identifier quotes and spacing are dropped on both sides.
 */
export function normalizeIndexColumn(column: string): string {
  return column.replace(/::regconfig/gi, "").replace(/"/g, "").replace(/\s+/g, "").toLowerCase();
}
