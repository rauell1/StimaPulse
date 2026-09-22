/** Widest sane bulk move in one step; beyond this is almost certainly a typo. */
export const MIN_PRICE_ADJUSTMENT_PCT = -90;
export const MAX_PRICE_ADJUSTMENT_PCT = 500;

/**
 * Scales the given price fields of the selected items by a percentage.
 *
 * Amounts are rounded to two decimals so a chain of adjustments cannot
 * accumulate binary-floating-point dust in a money field, and only the
 * selected ids are touched, so an operator can filter the table first and
 * adjust exactly what they can see.
 */
export function adjustPrices<T extends { id: string }>(
  items: T[],
  ids: Iterable<string>,
  percentChange: number,
  fields: readonly (keyof T)[],
): { items: T[]; adjusted: number } | { error: string } {
  if (!Number.isFinite(percentChange)) {
    return { error: "Enter a percentage change." };
  }
  if (percentChange === 0) {
    return { error: "A 0% change would leave every price as it is." };
  }
  if (
    percentChange < MIN_PRICE_ADJUSTMENT_PCT ||
    percentChange > MAX_PRICE_ADJUSTMENT_PCT
  ) {
    return {
      error: `Keep the change between ${MIN_PRICE_ADJUSTMENT_PCT}% and ${MAX_PRICE_ADJUSTMENT_PCT}%.`,
    };
  }

  const selected = new Set(ids);
  if (selected.size === 0) {
    return { error: "Select at least one item to adjust." };
  }

  const present = new Set(items.map((item) => item.id));
  const missing = [...selected].find((id) => !present.has(id));
  if (missing) {
    return { error: `No item with id ${missing} exists to adjust.` };
  }

  const factor = 1 + percentChange / 100;
  let adjusted = 0;

  const next = items.map((item) => {
    if (!selected.has(item.id)) return item;
    adjusted += 1;
    const patch: Partial<T> = {};
    for (const field of fields) {
      const value = item[field];
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      patch[field] = (Math.round(value * factor * 100) / 100) as T[keyof T];
    }
    return { ...item, ...patch };
  });

  return { items: next, adjusted };
}
