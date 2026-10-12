import type { BuildableSystem } from "@/domain/sizing";
export function EquipmentCompatibility({ sizing }: { sizing: BuildableSystem }) {
  if (!sizing.equipmentCompatibility?.length) return null;
  return <section className="engineering-details engineering-details-spaced" aria-label="Equipment compatibility checks">
    <h4>Equipment compatibility checks</h4>
    <ul>{sizing.equipmentCompatibility.map(check => <li key={check.message}><strong>{check.status === "pass" ? "Pass" : check.status === "fail" ? "Failed" : "Not assessed"}:</strong> {check.message}</li>)}</ul>
    <p>These checks use supplied ratings and the stated wiring assumptions. Confirm the exact device pair, firmware, wiring and protection settings with an installer.</p>
  </section>;
}
