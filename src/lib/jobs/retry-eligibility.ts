import { sql } from "drizzle-orm";

/** Shared by diagnostics and the mutation; never resurrect completed or deleted work. Uses alias j. */
export function retryableJob() {
  return sql`(
    (j.kind='authoritative-run' AND EXISTS (
      SELECT 1 FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id JOIN sites s ON s.id=c.site_id
      WHERE r.id=j.entity_id AND s.organization_id=j.organization_id AND s.deleted_at IS NULL AND c.deleted_at IS NULL
        AND r.authority='authoritative' AND r.status='failed'))
    OR (j.kind='optimization-study' AND EXISTS (
      SELECT 1 FROM optimization_studies t JOIN scenarios c ON c.id=t.scenario_id JOIN sites s ON s.id=c.site_id
      WHERE t.id=j.entity_id AND t.organization_id=j.organization_id AND s.organization_id=j.organization_id
        AND s.deleted_at IS NULL AND c.deleted_at IS NULL AND t.status='failed'))
    OR (j.kind='report-artifact' AND EXISTS (
      SELECT 1 FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id JOIN sites s ON s.id=c.site_id
      WHERE r.id=j.entity_id AND s.organization_id=j.organization_id AND s.deleted_at IS NULL AND c.deleted_at IS NULL
        AND r.status='succeeded') AND NOT EXISTS (
      SELECT 1 FROM generated_reports g WHERE g.calculation_run_id=j.entity_id AND g.format='json' AND g.status='succeeded'))
  )`;
}
