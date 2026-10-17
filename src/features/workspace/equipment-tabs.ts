import type { OrganizationRole } from "@/db/schema";

export type EquipmentTabId = "yours" | "catalog" | "microinverters";

export type EquipmentTab = { id: EquipmentTabId; label: string; href: string };

/**
 * Whether the "Catalog and prices" tab is offered. The catalog page repeats
 * its own server-side check; hiding the tab is presentation only.
 */
export function canSeeCatalogTab(role: OrganizationRole | null | undefined, isCatalogAdmin = false): boolean {
  return isCatalogAdmin || role === "owner" || role === "admin";
}

/** The tabs that make up the single Equipment place, in display order. */
export function equipmentTabs(showCatalog: boolean): EquipmentTab[] {
  return [
    { id: "yours", label: "Your equipment", href: "/workspace/equipment" },
    ...(showCatalog ? [{ id: "catalog" as const, label: "Catalog and prices", href: "/workspace/admin/catalog" }] : []),
    { id: "microinverters", label: "Microinverter calculator", href: "/workspace/microinverters" },
  ];
}
