import { solarProvenance } from "@/domain/solar-resource";

/**
 * States what a result's solar data is based on: measured climatology for
 * the site, the reviewed synthetic market default, hand-entered values, or
 * a legacy run without provenance. Rendered wherever a result is presented
 * (plan preview, simulation, report).
 */
export function SolarProvenanceBadge({
  source,
}: {
  source: string | undefined;
}) {
  const provenance = solarProvenance(source);
  return (
    <span
      className={`provenance-badge provenance-${provenance.kind}`}
      title={provenance.detail}
      role="note"
    >
      {provenance.label}
    </span>
  );
}
