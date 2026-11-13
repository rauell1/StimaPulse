import { describe, expect, it } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";
import { runAuthoritativeServer } from "@/domain/engine";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { runAnnualSimulation } from "@/domain/annual-engine";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { runEngineeringReview } from "@/features/workspace/run-engineering-review";
import type { RunRecord } from "@/features/workspace/run-queries";
import {
  buildRunDocument,
  parseDocumentExportOptions,
  serializeDocumentExportQuery,
} from "./run-document";

function makeRun(): RunRecord {
  const inputs = baseFixture();
  inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
  const outputs = runAuthoritativeServer(inputs);
  const annual = runAnnualSimulation(annualizePreviewInputs(inputs));
  outputs.annual = annual;
  const review = runEngineeringReview(inputs, outputs, annual);
  outputs.designAssessment = review.designAssessment;
  outputs.sensitivity = review.sensitivity;
  return {
    id: "11111111-1111-4111-8111-111111111111",
    scenarioId: "22222222-2222-4222-8222-222222222222",
    scenarioName: "Balanced Hybrid",
    siteName: "Nairobi Hub",
    countryCode: "KE",
    timezone: "Africa/Nairobi",
    organizationName: "StimaPulse EPC",
    assumptionVersion: 1,
    regionalDataVersions: { tariffs: "v1" },
    engineName: "StimaPulse",
    engineVersion: "1.3.0",
    schemaVersion: inputs.schemaVersion,
    authority: "authoritative",
    status: "succeeded",
    inputs,
    outputs,
    requestedBy: "fixture",
    createdAt: new Date("2026-10-07T18:00:00Z"),
    completedAt: new Date("2026-10-07T18:01:00Z"),
    aiAnalysis: "First executive paragraph.\n\nSecond recommendation.",
  };
}

describe("document export options", () => {
  it("parses and serializes URL export customization parameters deterministically", () => {
    const parsed = parseDocumentExportOptions(
      new URLSearchParams("hideUnitPrices=1&includeSld=0&includeSensitivity=0&includeAppendices=0&includeAi=0"),
    );
    expect(parsed).toEqual({
      hideUnitPrices: true,
      includeSld: false,
      includeSensitivity: false,
      includeEngineeringAppendices: false,
      includeAiCommentary: false,
    });
    expect(serializeDocumentExportQuery(parsed)).toBe(
      "?hideUnitPrices=1&includeSld=0&includeSensitivity=0&includeAppendices=0&includeAi=0",
    );
    expect(serializeDocumentExportQuery(parseDocumentExportOptions({}))).toBe("");
  });

  it("applies hideUnitPrices and section toggles cleanly without breaking default buildRunDocument", () => {
    const run = makeRun();
    const brand = { name: "StimaPulse EPC" };

    const fullDoc = buildRunDocument(run, brand);
    expect(fullDoc.sections.some((s) => s.title === "Sensitivity analysis")).toBe(true);
    expect(fullDoc.sections.some((s) => s.title === "Hourly dispatch and charging schedules")).toBe(true);
    expect(fullDoc.sections.some((s) => s.title === "Saved assessment commentary")).toBe(true);
    const fullBom = fullDoc.sections.find((s) => s.title === "Itemized quotation and scope");
    expect(fullBom?.tables?.[0]?.columns).toContain("Unit price");
    const fullSched = fullDoc.sections.find((s) => s.title === "Equipment and engineering schedule");
    expect(fullSched?.diagrams?.length).toBe(1);

    const customDoc = buildRunDocument(run, brand, {
      hideUnitPrices: true,
      includeSld: false,
      includeSensitivity: false,
      includeEngineeringAppendices: false,
      includeAiCommentary: false,
    });
    expect(customDoc.sections.some((s) => s.title === "Sensitivity analysis")).toBe(false);
    expect(customDoc.sections.some((s) => s.title === "Hourly dispatch and charging schedules")).toBe(false);
    expect(customDoc.sections.some((s) => s.title === "Equipment evidence and procurement confirmation")).toBe(false);
    expect(customDoc.sections.some((s) => s.title === "Assessment record and calculation provenance")).toBe(false);
    expect(customDoc.sections.some((s) => s.title === "Saved assessment commentary")).toBe(false);
    const customBom = customDoc.sections.find((s) => s.title === "Itemized quotation and scope");
    expect(customBom?.tables?.[0]?.columns).toEqual(["Item / specification", "Quantity"]);
    const customSched = customDoc.sections.find((s) => s.title === "Equipment and engineering schedule");
    expect(customSched?.diagrams).toBeUndefined();
  });
});
