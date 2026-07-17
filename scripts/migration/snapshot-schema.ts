import { z } from "zod";

/**
 * The V1 snapshot interchange format (docs/DATA_MIGRATION_PLAN.md).
 * Produced by export-snapshot.ts from the live Supabase project (or by
 * synthetic-snapshot.ts for machinery rehearsals); consumed by import.ts.
 * Everything is validated before a single row is written.
 */

export const v1UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().min(3),
  email_verified: z.boolean(),
  created_at: z.string(),
});

export const v1SavedScenarioSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  name: z.string().min(1),
  config: z.unknown(),
  finance: z.unknown(),
  performance: z.unknown(),
  location: z.unknown(),
  engineering: z.unknown().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const v1SimulationRunSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  scenario_id: z.string().uuid().nullable(),
  name: z.string(),
  solar_capacity_kw: z.number().nullable(),
  battery_capacity_kwh: z.number().nullable(),
  inverter_kw: z.number().nullable(),
  system_mode: z.string().nullable(),
  location_name: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  total_minutes: z.number().nullable(),
  summary_json: z.unknown().nullable(),
  created_at: z.string(),
});

export const v1SnapshotSchema = z.object({
  snapshotId: z.string().min(1),
  exportedAt: z.string(),
  source: z.string().min(1),
  users: z.array(v1UserSchema),
  saved_scenarios: z.array(v1SavedScenarioSchema),
  simulation_runs: z.array(v1SimulationRunSchema),
});

export type V1Snapshot = z.infer<typeof v1SnapshotSchema>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Deterministic UUID derivation so re-running the import is idempotent:
 * the same V1 entity always maps to the same V2 id (sha256-based, RFC-4122
 * version bits set so Postgres accepts it as a uuid).
 */
import { createHash } from "node:crypto";

export function deriveUuid(namespace: string, key: string): string {
  const hex = createHash("sha256")
    .update(`${namespace}:${key}`)
    .digest("hex")
    .slice(0, 32);
  const bytes = hex.split("");
  bytes[12] = "5"; // version 5-style
  bytes[16] = ((parseInt(bytes[16], 16) & 0x3) | 0x8).toString(16); // variant
  const s = bytes.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
