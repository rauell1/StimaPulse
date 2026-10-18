import Link from "next/link";
import { equipmentTabs, type EquipmentTabId } from "@/features/workspace/equipment-tabs";

/** Shared tab bar for the Equipment place: own models, catalog, calculator. */
export function EquipmentTabBar({ active, showCatalog }: { active: EquipmentTabId; showCatalog: boolean }) {
  return (
    <nav className="delivery-toc equipment-tabs" aria-label="Equipment">
      {equipmentTabs(showCatalog).map((tab) => (
        <Link key={tab.id} href={tab.href} aria-current={tab.id === active ? "page" : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
