import { writeFileSync } from "node:fs";
import type { V1Snapshot } from "./snapshot-schema";

/**
 * Synthetic V1-shaped snapshot for MACHINERY rehearsals. Clearly not real
 * data — every email is @rehearsal.invalid. Exercises the mapping's edge
 * cases: verified/unverified users, duplicate scenario names, runs with and
 * without a scenario link, an orphaned run, and jsonb shape variation.
 */

const U1 = "11111111-aaaa-4aaa-8aaa-111111111111";
const U2 = "22222222-bbbb-4bbb-8bbb-222222222222";
const S1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const S2 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const S3 = "cccccccc-3333-4333-8333-cccccccccccc";

const snapshot: V1Snapshot = {
  snapshotId: "synthetic-rehearsal-1",
  exportedAt: new Date().toISOString(),
  source: "synthetic",
  users: [
    { id: U1, email: "Amina@Rehearsal.invalid ", email_verified: true, created_at: "2026-01-10T08:00:00Z" },
    { id: U2, email: "ben@rehearsal.invalid", email_verified: false, created_at: "2026-02-14T09:30:00Z" },
  ],
  saved_scenarios: [
    {
      id: S1, user_id: U1, name: "Nairobi HQ baseline",
      config: { pvKw: 6, batteryKwh: 10, systemMode: "hybrid" },
      finance: { capexKes: 1200000, tariffKesPerKwh: 25 },
      performance: { selfSufficiencyPct: 62 },
      location: { name: "Nairobi HQ", county: "Nairobi", lat: -1.29, lng: 36.82 },
      engineering: { cableSizeMm2: 10 },
      created_at: "2026-03-01T10:00:00Z", updated_at: "2026-03-05T10:00:00Z",
    },
    {
      // Duplicate name for the same user — exercises dedup suffixing.
      id: S2, user_id: U1, name: "Nairobi HQ baseline",
      config: { pvKw: 8, batteryKwh: 15 },
      finance: {},
      performance: {},
      location: { name: "Nairobi HQ", lat: -1.29, lng: 36.82 },
      engineering: null,
      created_at: "2026-03-10T10:00:00Z", updated_at: "2026-03-10T10:00:00Z",
    },
    {
      id: S3, user_id: U2, name: "Mombasa depot",
      config: { pvKw: 20 },
      finance: { capexKes: 4000000 },
      performance: {},
      location: {}, // missing location — exercises defaulting + exception
      engineering: null,
      created_at: "2026-04-01T10:00:00Z", updated_at: "2026-04-01T10:00:00Z",
    },
  ],
  simulation_runs: [
    {
      id: "dddddddd-4444-4444-8444-dddddddddddd", user_id: U1, scenario_id: S1,
      name: "Baseline run", solar_capacity_kw: 6, battery_capacity_kwh: 10,
      inverter_kw: 5, system_mode: "hybrid", location_name: "Nairobi HQ",
      latitude: -1.29, longitude: 36.82, total_minutes: 1440,
      summary_json: { totalSolarKwh: 28.4, totalSavingsKes: 690, selfSufficiencyPct: 61.5 },
      created_at: "2026-03-05T11:00:00Z",
    },
    {
      // Run without a scenario link — exercises the exception report.
      id: "eeeeeeee-5555-4555-8555-eeeeeeeeeeee", user_id: U2, scenario_id: null,
      name: "Ad-hoc sizing", solar_capacity_kw: 20, battery_capacity_kwh: 40,
      inverter_kw: 15, system_mode: "hybrid", location_name: "Mombasa",
      latitude: -4.05, longitude: 39.67, total_minutes: 720,
      summary_json: { totalSolarKwh: 96.2 },
      created_at: "2026-04-02T11:00:00Z",
    },
  ],
};

const outFile = process.argv[2] ?? "v1-snapshot-synthetic.json";
writeFileSync(outFile, JSON.stringify(snapshot, null, 1));
console.log(JSON.stringify({ wrote: outFile, users: 2, scenarios: 3, runs: 2 }));
