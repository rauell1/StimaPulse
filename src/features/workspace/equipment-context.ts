import "server-only";
import { loadSizingCatalog } from "./sizing-catalog-source";
import { resolveAutomaticDraft, type PlanDraft } from "./plan-draft";
/** Project summaries must resolve private revisions in the addressed workspace. */
export async function resolveWorkspaceEquipment(draft: PlanDraft, organizationId: string) {
  return resolveAutomaticDraft(draft, await loadSizingCatalog(organizationId, draft.countryCode)).draft;
}
/** Live pricing is advisory: a saved report remains usable from its immutable inputs. */
export async function reportEquipmentFreshness(organizationId: string, region: string, recordedAt: Date) {
  try {
    const catalog = await loadSizingCatalog(organizationId, region);
    const editedAt = catalog.governance.operatorEditedAt ?? null;
    return { unavailable: false, editedAt, changed: Boolean(editedAt && new Date(editedAt) > recordedAt) };
  } catch {
    return { unavailable: true, editedAt: null, changed: false };
  }
}
