import { describe, expect, it } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";
import { runAuthoritativeServer } from "@/domain/engine";
import { sizeSystem, DEFAULT_SIZING_REQUEST } from "@/domain/sizing";
import { explainCalculation } from "@/domain/calculation-explanation";
import type { RunRecord } from "@/features/workspace/run-queries";
import { buildRunDocument } from "./run-document";

/**
 * Every number the report and proposal show for a fixed saved run. The
 * snapshot was generated on main before the simplification work; a
 * presentation change must never alter it.
 */
function savedRun(): RunRecord {
  const inputs = baseFixture();
  inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
  const outputs = runAuthoritativeServer(inputs);
  return { id: "11111111-1111-4111-8111-111111111111", scenarioId: "22222222-2222-4222-8222-222222222222", scenarioName: "Option A", siteName: "Main campus", countryCode: "KE", timezone: "Africa/Nairobi", organizationName: "Fixture organization", assumptionVersion: 1, regionalDataVersions: {}, engineName: "Saved engine", engineVersion: "1", schemaVersion: inputs.schemaVersion, authority: "authoritative", status: "succeeded", inputs, outputs, requestedBy: "fixture", createdAt: new Date("2026-10-07T18:00:00Z"), completedAt: new Date("2026-10-07T18:01:00Z"), aiAnalysis: null };
}

describe("report numbers", () => {
  it("stay identical for a saved run", () => {
    const run = savedRun();
    const model = buildRunDocument(run, { name: "Issuing organization", contactEmail: "contact@example.test" });
    const numbers = {
      financial: run.outputs!.financial,
      dispatch: run.outputs!.dispatch,
      sections: model.sections.map((section) => ({ title: section.title, rows: section.rows, tables: (section.tables ?? []).map((table) => table.rows) })),
      findings: explainCalculation(run.inputs, run.outputs!).map((finding) => [finding.severity, finding.evidence]),
    };
    expect(numbers).toMatchSnapshot();
  });
});
