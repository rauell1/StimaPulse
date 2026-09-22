/**
 * Replaces the entry identified by `originalId` (an edit) or appends a new
 * one (a create), returning a new sorted list or a reason it cannot apply.
 *
 * Matching on `originalId` rather than the submitted id is what makes a
 * rename a rename: filtering by the new id would leave the old entry in
 * place and silently produce two products where the operator meant one.
 *
 * Lives outside actions.ts because that module is "use server", where every
 * export must be an async server action.
 */
export function upsertById<T extends { id: string }>(
  list: T[],
  item: T,
  originalId: string | undefined,
): T[] | { error: string } {
  const targetId = originalId ?? item.id;
  const exists = list.some((entry) => entry.id === targetId);

  if (originalId && !exists) {
    return { error: `No item with id ${originalId} exists to update.` };
  }
  // A create, or a rename onto an id another product already holds.
  if (item.id !== targetId || !originalId) {
    if (list.some((entry) => entry.id === item.id)) {
      return { error: `The id ${item.id} is already in use.` };
    }
  }

  const next = list.filter((entry) => entry.id !== targetId);
  next.push(item);
  return next.sort((a, b) => a.id.localeCompare(b.id));
}
