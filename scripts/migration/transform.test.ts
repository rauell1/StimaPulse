import { describe, expect, it } from "vitest";
import { transform } from "./transform";
import { deriveUuid, normalizeEmail, v1SnapshotSchema } from "./snapshot-schema";
import type { V1Snapshot } from "./snapshot-schema";

const U1 = "11111111-aaaa-4aaa-8aaa-111111111111";
const S1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function snapshot(overrides: Partial<V1Snapshot> = {}): V1Snapshot {
  return v1SnapshotSchema.parse({
    snapshotId: "test-1",
    exportedAt: "2026-07-17T00:00:00Z",
    source: "test",
    users: [
      { id: U1, email: " Amina@Example.COM ", email_verified: true, created_at: "2026-01-01T00:00:00Z" },
    ],
    saved_scenarios: [
      {
        id: S1, user_id: U1, name: "Baseline",
        config: { pvKw: 6 }, finance: {}, performance: {},
        location: { name: "Nairobi HQ", lat: -1.29 }, engineering: null,
        created_at: "2026-03-01T00:00:00Z", updated_at: "2026-03-01T00:00:00Z",
      },
    ],
    simulation_runs: [],
    ...overrides,
  });
}

describe("deriveUuid", () => {
  it("is deterministic and RFC-4122 shaped", () => {
    const a = deriveUuid("v1-org", U1);
    expect(a).toBe(deriveUuid("v1-org", U1));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(deriveUuid("v1-site", U1)).not.toBe(a); // namespaced
  });
});

describe("transform", () => {
  it("synthesizes one memberless org per user and an identity row", () => {
    const t = transform(snapshot());
    expect(t.orgRows).toHaveLength(1);
    expect(t.identityRows[0].normalizedEmail).toBe("amina@example.com");
    expect(t.identityRows[0].importedOrganizationId).toBe(t.orgRows[0].id);
    expect(t.identityRows[0].v1EmailVerified).toBe(true);
  });

  it("preserves V1 scenario ids and stores raw jsonb under raw_v1", () => {
    const t = transform(snapshot());
    expect(t.scenarioRows[0].id).toBe(S1);
    expect(t.scenarioRows[0].status).toBe("archived");
    const data = t.assumptionRows[0].data as { raw_v1: { config: unknown } };
    expect(data.raw_v1.config).toEqual({ pvKw: 6 });
  });

  it("suffixes duplicate scenario names within a site", () => {
    const s = snapshot();
    s.saved_scenarios.push({
      ...s.saved_scenarios[0],
      id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
    });
    const t = transform(s);
    const names = t.scenarioRows.map((r) => r.name);
    expect(new Set(names).size).toBe(2);
    expect(t.exceptions.some((e) => e.kind === "renamed")).toBe(true);
  });

  it("flags defaulted country and missing location in the exception report", () => {
    const s = snapshot();
    s.saved_scenarios[0].location = {};
    const t = transform(s);
    expect(t.siteRows[0].countryCode).toBe("KE");
    expect(t.exceptions.some((e) => e.kind === "defaulted" && e.entity === "site")).toBe(true);
    expect(t.exceptions.some((e) => e.detail.includes("Imported site"))).toBe(true);
  });

  it("excludes runs without an importable scenario and reports them", () => {
    const s = snapshot({
      simulation_runs: [
        {
          id: "eeeeeeee-5555-4555-8555-eeeeeeeeeeee", user_id: U1, scenario_id: null,
          name: "Ad-hoc", solar_capacity_kw: 5, battery_capacity_kwh: 10,
          inverter_kw: 5, system_mode: null, location_name: null,
          latitude: null, longitude: null, total_minutes: null,
          summary_json: { x: 1 }, created_at: "2026-01-02T00:00:00Z",
        },
      ],
    });
    const t = transform(s);
    expect(t.runRows).toHaveLength(0);
    expect(t.exceptions.some((e) => e.kind === "unlinked")).toBe(true);
  });

  it("labels imported runs as illustrative v1-import, never authoritative", () => {
    const s = snapshot({
      simulation_runs: [
        {
          id: "dddddddd-4444-4444-8444-dddddddddddd", user_id: U1, scenario_id: S1,
          name: "Run", solar_capacity_kw: 6, battery_capacity_kwh: 10,
          inverter_kw: 5, system_mode: "hybrid", location_name: "Nairobi HQ",
          latitude: -1.29, longitude: 36.82, total_minutes: 1440,
          summary_json: { totalSolarKwh: 28 }, created_at: "2026-03-02T00:00:00Z",
        },
      ],
    });
    const t = transform(s);
    expect(t.runRows[0].authority).toBe("illustrative");
    expect(t.runRows[0].engineName).toBe("safaricharge-v1-import");
    expect((t.runRows[0].inputs as { note: string }).note).toContain("not reproducible");
  });

  it("drops scenarios whose user is missing and reports the orphan", () => {
    const s = snapshot();
    s.saved_scenarios[0].user_id = "99999999-9999-4999-8999-999999999999";
    const t = transform(s);
    expect(t.scenarioRows).toHaveLength(0);
    expect(t.exceptions.some((e) => e.kind === "orphan")).toBe(true);
  });
});

describe("normalizeEmail parity with the claim flow", () => {
  it("matches the app-side normalization", () => {
    expect(normalizeEmail(" User@X.COM ")).toBe("user@x.com");
  });
});
