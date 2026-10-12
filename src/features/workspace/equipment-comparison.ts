import type { SizingCatalog } from "@/domain/sizing/catalog";
import { runPreview } from "@/domain/engine";
import { resolveAutomaticDraft, draftToPreviewInputs, type PlanDraft } from "./plan-draft";
export type EquipmentChoices = Pick<PlanDraft, "selectedInverterId" | "selectedPanelId" | "selectedBatteryId">;
/** Each option changes only equipment selections; all demand, weather and tariff inputs stay fixed. */
export function compareEquipmentOption(draft: PlanDraft, catalog: SizingCatalog, choices: Partial<EquipmentChoices>) {
  try {
    const selected = { ...draft, ...choices, autoSize: true };
    const resolved = resolveAutomaticDraft(selected, catalog);
    const inputs = draftToPreviewInputs(resolved.draft, { catalog });
    const outputs = runPreview(inputs);
    return { ok: true as const, sizing: resolved.sizing, inputs, outputs };
  } catch (error) { return { ok: false as const, error: error instanceof Error ? error.message : "This equipment combination could not be assessed." }; }
}
