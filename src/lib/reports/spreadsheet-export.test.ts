import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { baseFixture } from "@/domain/engine/fixtures";
import { runAuthoritativeServer } from "@/domain/engine";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { runAnnualSimulation } from "@/domain/annual-engine";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import type { RunRecord } from "@/features/workspace/run-queries";
import { buildRunCsv, buildRunWorkbook, formatCsvCell } from "./spreadsheet-export";

function makeRunRecord(): RunRecord {
  const inputs = baseFixture();
  inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
  const outputs = runAuthoritativeServer(inputs);
  outputs.annual = runAnnualSimulation(annualizePreviewInputs(inputs));
  return {
    id: "11111111-1111-4111-8111-111111111111",
    scenarioId: "22222222-2222-4222-8222-222222222222",
    scenarioName: "Option A",
    siteName: "Aga Khan",
    countryCode: "KE",
    timezone: "Africa/Nairobi",
    organizationName: "Rauell Systems",
    assumptionVersion: 5,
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
    aiAnalysis: null,
  };
}

describe("spreadsheet-export", () => {
  it("escapes CSV quotes and neutralizes spreadsheet formula prefixes while preserving negative numbers", () => {
    expect(formatCsvCell(-125.5)).toBe("-125.5");
    expect(formatCsvCell("-125.5")).toBe("-125.5");
    expect(formatCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(formatCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(formatCsvCell('Solar, "Tier 1"')).toBe('"Solar, ""Tier 1"""');
  });

  it("exports BoM, 20-year cashflows, 24h dispatch, and monthly CSV files", () => {
    const run = makeRunRecord();

    const bom = buildRunCsv(run, "bom");
    expect(bom.filename).toBe(`stimapulse-bom-${run.id}.csv`);
    expect(bom.content).toContain("Category,Description,Specification,Quantity,Unit,Unit Price");
    expect(bom.content).toContain("Total Turnkey Estimate");

    const hiddenBom = buildRunCsv(run, "bom", { hideUnitPrices: true });
    expect(hiddenBom.content).not.toContain("Unit Price");
    expect(hiddenBom.content).not.toContain("Total Turnkey Estimate");

    const cashflows = buildRunCsv(run, "cashflows");
    expect(cashflows.content).toContain("Year,Gross Saving");
    expect(cashflows.content.trim().split("\r\n").length).toBeGreaterThanOrEqual(run.inputs.financial.analysisYears + 2);

    const dispatch = buildRunCsv(run, "dispatch");
    expect(dispatch.content.trim().split("\r\n")).toHaveLength(25);

    const monthly = buildRunCsv(run, "monthly");
    expect(monthly.content.trim().split("\r\n")).toHaveLength(13);
    expect(monthly.content).toContain("January");
    expect(monthly.content).toContain("December");
  });

  it("builds a valid 5-sheet OOXML .xlsx workbook with fflate", () => {
    const run = makeRunRecord();
    const { filename, bytes } = buildRunWorkbook(run);
    expect(filename).toBe(`stimapulse-workbook-${run.id}.xlsx`);

    const archive = unzipSync(bytes);
    expect(Object.keys(archive)).toEqual(
      expect.arrayContaining([
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/workbook.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/worksheets/sheet1.xml",
        "xl/worksheets/sheet2.xml",
        "xl/worksheets/sheet3.xml",
        "xl/worksheets/sheet4.xml",
        "xl/worksheets/sheet5.xml",
      ]),
    );

    const workbookXml = strFromU8(archive["xl/workbook.xml"]);
    expect(workbookXml).toContain('name="Summary"');
    expect(workbookXml).toContain('name="Bill of Materials"');
    expect(workbookXml).toContain('name="20-Year Cashflows"');
    expect(workbookXml).toContain('name="24h Dispatch"');
    expect(workbookXml).toContain('name="Monthly Energy"');

    const sheet2 = strFromU8(archive["xl/worksheets/sheet2.xml"]);
    expect(sheet2).toContain("Total Turnkey Estimate");

    const hidden = unzipSync(buildRunWorkbook(run, { hideUnitPrices: true }).bytes);
    const hiddenSheet2 = strFromU8(hidden["xl/worksheets/sheet2.xml"]);
    expect(hiddenSheet2).not.toContain("Unit Price");
  });
});
