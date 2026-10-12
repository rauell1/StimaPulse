import type { BuildableSystem } from "@/domain/sizing";
export function EquipmentCompatibility({ sizing }: { sizing: BuildableSystem }) {
  if (!sizing.equipmentCompatibility?.length) return null;
  return <section className="engineering-details engineering-details-spaced compatibility-panel" aria-label="Equipment compatibility checks">
    <h4>Equipment compatibility checks</h4>
    <ul className="compatibility-checks">{sizing.equipmentCompatibility.map(check => <li key={check.message}><strong className={`compatibility-status is-${check.status === "pass" ? "pass" : check.status === "fail" ? "fail" : "unassessed"}`}>{check.status === "pass" ? "Pass" : check.status === "fail" ? "Failed" : "Not assessed"}<span className="sr-only">:</span></strong> <span>{check.message}</span></li>)}</ul>
    <p className="sizing-note">These checks use supplied ratings and the stated wiring assumptions. Confirm the exact device pair, firmware, wiring and protection settings with an installer.</p>
  </section>;
}
