/**
 * Case-insensitive match across the fields an operator would recognise a
 * product by.
 *
 * Every whitespace-separated term must appear somewhere, so "deye 60"
 * narrows to 60 kW Deye units rather than widening to everything Deye.
 */
export function matchesQuery(
  query: string,
  ...fields: (string | number)[]
): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = fields.join(" ").toLowerCase();
  return terms.every((term) => haystack.includes(term));
}
