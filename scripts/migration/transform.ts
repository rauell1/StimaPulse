import type { sites } from '../../src/db/schema';
import { normalizeEmail, deriveUuid, type V1Snapshot } from './snapshot-schema';

/** Pure snapshot->V2 transform. Tested in transform.test.ts. */
export interface Exception {
  kind: string;
  entity: string;
  id: string;
  detail: string;
}

export function transform(snapshot: V1Snapshot) {
  const exceptions: Exception[] = [];
  const usersById = new Map(snapshot.users.map((u) => [u.id, u]));

  const orgRows = snapshot.users.map((user) => ({
    id: deriveUuid("v1-org", user.id),
    name: `${normalizeEmail(user.email).split("@")[0]}'s imported workspace`,
  }));

  const identityRows = snapshot.users.map((user) => ({
    v1UserId: user.id,
    normalizedEmail: normalizeEmail(user.email),
    v1EmailVerified: user.email_verified,
    importedOrganizationId: deriveUuid("v1-org", user.id),
    sourceSnapshot: snapshot.snapshotId,
  }));

  // One site per distinct (user, location name); missing location data
  // defaults to KE/Nairobi and is flagged in the exception report.
  const siteKey = (userId: string, locationName: string) =>
    deriveUuid("v1-site", `${userId}|${locationName}`);
  const siteRows = new Map<string, typeof sites.$inferInsert>();
  const scenarioSiteIds = new Map<string, string>();

  const nameCounts = new Map<string, number>();
  const scenarioRows = snapshot.saved_scenarios.flatMap((s) => {
    if (!usersById.has(s.user_id)) {
      exceptions.push({ kind: "orphan", entity: "saved_scenario", id: s.id, detail: "user not in snapshot" });
      return [];
    }
    const location = (s.location ?? {}) as { name?: string; country?: string };
    const locationName = location.name?.trim() || "Imported site";
    if (!location.name) {
      exceptions.push({ kind: "defaulted", entity: "saved_scenario", id: s.id, detail: "no location name; grouped under 'Imported site'" });
    }
    const countryCode = /^[A-Z]{2}$/.test(location.country ?? "") ? location.country! : "KE";
    if (!location.country) {
      exceptions.push({ kind: "defaulted", entity: "site", id: s.id, detail: "country defaulted to KE (V1 stored none)" });
    }
    const siteId = siteKey(s.user_id, locationName);
    siteRows.set(siteId, {
      id: siteId,
      organizationId: deriveUuid("v1-org", s.user_id),
      name: locationName,
      countryCode,
      timezone: "Africa/Nairobi",
      location: s.location ?? {},
    });
    scenarioSiteIds.set(s.id, siteId);

    // Dedupe names within a site (V1 allowed duplicates; V2 does not).
    const key = `${siteId}|${s.name}`;
    const seen = nameCounts.get(key) ?? 0;
    nameCounts.set(key, seen + 1);
    const name = seen === 0 ? s.name : `${s.name} (v1 ${s.id.slice(0, 8)})`;
    if (seen > 0) {
      exceptions.push({ kind: "renamed", entity: "scenario", id: s.id, detail: `duplicate name suffixed: "${name}"` });
    }

    return [{
      id: s.id,
      siteId,
      name,
      status: "archived" as const,
      activeAssumptionSetId: deriveUuid("v1-assumptions", s.id),
    }];
  });

  const assumptionRows = scenarioRows.map((row) => {
    const source = snapshot.saved_scenarios.find((s) => s.id === row.id)!;
    return {
      id: deriveUuid("v1-assumptions", source.id),
      scenarioId: source.id,
      version: 1,
      schemaVersion: "v1-import",
      data: {
        raw_v1: {
          config: source.config,
          finance: source.finance,
          performance: source.performance,
          location: source.location,
          engineering: source.engineering,
        },
      },
      regionalDataVersions: { "v1-snapshot": snapshot.snapshotId },
      createdBy: `v1-import:${source.user_id}`,
    };
  });

  const scenarioIds = new Set(scenarioRows.map((r) => r.id));
  const runRows = snapshot.simulation_runs.flatMap((run) => {
    if (!run.scenario_id || !scenarioIds.has(run.scenario_id)) {
      exceptions.push({
        kind: run.scenario_id ? "orphan" : "unlinked",
        entity: "simulation_run",
        id: run.id,
        detail: run.scenario_id ? "scenario not importable" : "no scenario link in V1; not imported",
      });
      return [];
    }
    return [{
      id: run.id,
      scenarioId: run.scenario_id,
      assumptionSetId: deriveUuid("v1-assumptions", run.scenario_id),
      engineName: "safaricharge-v1-import",
      engineVersion: "v1",
      schemaVersion: "v1-import",
      authority: "illustrative" as const,
      status: "succeeded" as const,
      inputs: {
        v1: {
          name: run.name,
          solar_capacity_kw: run.solar_capacity_kw,
          battery_capacity_kwh: run.battery_capacity_kwh,
          inverter_kw: run.inverter_kw,
          system_mode: run.system_mode,
          location_name: run.location_name,
          latitude: run.latitude,
          longitude: run.longitude,
          total_minutes: run.total_minutes,
        },
        note: "V1 persisted summaries only; full inputs unavailable — not reproducible.",
      },
      outputs: run.summary_json ?? null,
      requestedBy: `v1-import:${run.user_id}`,
    }];
  });

  return {
    orgRows,
    identityRows,
    siteRows: [...siteRows.values()],
    scenarioRows,
    assumptionRows,
    runRows,
    exceptions,
  };
}

