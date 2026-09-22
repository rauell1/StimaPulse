/**
 * Suggests an unused id for a copy of `sourceId`.
 *
 * Duplicating is meant to be a starting point an operator then edits, so
 * the suggestion only has to be free and obviously derived: "deye-hv-60"
 * becomes "deye-hv-60-copy", then "-copy-2" and so on if those are taken.
 */
export function suggestDuplicateId(
  sourceId: string,
  existingIds: Iterable<string>,
): string {
  const taken = new Set(existingIds);
  const base = `${sourceId}-copy`;
  if (!taken.has(base)) return base;

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  // Practically unreachable; keeps the return type honest.
  return `${base}-${Date.now()}`;
}
