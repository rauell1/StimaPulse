import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import { PDFParse } from "pdf-parse";
import { baseFixture } from "@/domain/engine/fixtures";
import { runAuthoritativeServer } from "@/domain/engine";
import type { RunRecord } from "@/features/workspace/run-queries";
import { formatMoneyMinor, formatCurrencyAmount } from "@/lib/format";
import { sizeSystem, DEFAULT_SIZING_REQUEST } from "@/domain/sizing";
import { buildRunDocument } from "./run-document";
import { renderWordDocument } from "./word-document";
import { renderPdfDocument } from "./pdf-document";

export function documentFixture(): RunRecord {
  const inputs = baseFixture();
  const outputs = runAuthoritativeServer(inputs);
  // Deliberately differ from current engine output: exports must use saved figures.
  outputs.financial.savingsYear1Minor = 123456789;
  outputs.financial.npvMinor = -9876543;
  outputs.financial.irrFrac = 0;
  outputs.financial.simplePaybackYears = 0;
  return { id: "11111111-1111-4111-8111-111111111111", scenarioId: "22222222-2222-4222-8222-222222222222", scenarioName: "Option A", siteName: "Aga Khan", countryCode: "KE", timezone: "Africa/Nairobi", organizationName: "Rauell Systems", assumptionVersion: 5, regionalDataVersions: {}, engineName: "Saved engine", engineVersion: "1", schemaVersion: inputs.schemaVersion, authority: "preview", status: "succeeded", inputs, outputs, requestedBy: "fixture", createdAt: new Date("2026-10-07T18:00:00Z"), completedAt: new Date("2026-10-07T18:01:00Z"), aiAnalysis: null };
}

describe("saved run document exports", () => {
  it("uses saved values, web currency formatting, zero metrics and preview status", () => {
    const run = documentFixture();
    const model = buildRunDocument(run, { name: run.organizationName });
    const rows = Object.fromEntries(model.sections.flatMap(s => s.rows));
    expect(rows["Modelled first-year saving"]).toBe(formatMoneyMinor(123456789, run.inputs.site.currency, 2, "KE"));
    expect(rows["Simple payback"]).toBe("0.0 years");
    expect(rows["Internal rate of return"]).toBe("0.0%");
    expect(rows.Status).toBe("PLANNING PREVIEW");
    expect(model.date).toBe("2026-10-07T18:01:00.000Z");
    expect(model.issuer).toBe("Rauell Systems");
  });
  it("uses ISO market exponents and preserves unavailable metrics", () => {
    const run = documentFixture(); run.inputs.site.currency = "UGX";
    run.outputs!.financial.irrFrac = null;
    const rows = Object.fromEntries(buildRunDocument(run, { name: run.organizationName }).sections.flatMap(s => s.rows));
    expect(rows["Modelled first-year saving"]).toBe(formatMoneyMinor(123456789, "UGX", 0, "UG"));
    expect(rows["Internal rate of return"]).toBe("Not available from this run");
  });
  it("omits catalog quotations in a different currency instead of relabelling them", () => {
    const run = documentFixture();
    run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    run.inputs.site.currency = "UGX";
    const foreign = Object.fromEntries(buildRunDocument(run, { name: run.organizationName }).sections.flatMap(s => s.rows));
    expect(foreign).not.toHaveProperty("Indicative turnkey cost including VAT");
    run.inputs.site.currency = "KES";
    const domestic = Object.fromEntries(buildRunDocument(run, { name: run.organizationName }).sections.flatMap(s => s.rows));
    expect(domestic["Indicative turnkey cost including VAT"]).toBe(formatCurrencyAmount(run.inputs.engineeringSizing.cost.total, "KES", "KE", 2));
  });
  it("generates identical real OOXML packages with escaped content and page fields", () => {
    const run = documentFixture(); run.siteName = 'A & B <Client>';
    const model = buildRunDocument(run, { name: "Rauell Systems" });
    const first = renderWordDocument(model);
    expect(renderWordDocument(model)).toEqual(first);
    const parts = unzipSync(first);
    const document = strFromU8(parts["word/document.xml"]);
    expect(document).toContain("A &amp; B &lt;Client&gt;");
    expect(document).toContain("PLANNING PREVIEW");
    expect(document).toContain("0.0 years");
    expect(document).not.toContain("StimaPulse");
    expect(strFromU8(parts["word/footer1.xml"])).toContain('w:instr="PAGE"');
    expect(strFromU8(parts["word/settings.xml"])).toContain('w:autoHyphenation w:val="false"');
  });
  it("generates byte-identical PDFs with run metadata and embedded fonts", async () => {
    const model = buildRunDocument(documentFixture(), { name: "Rauell Systems" });
    const first = await renderPdfDocument(model);
    expect(await renderPdfDocument(model)).toEqual(first);
    const pdf = await PDFDocument.load(first);
    expect(pdf.getAuthor()).toBe("Rauell Systems");
    expect(pdf.getCreationDate()?.toISOString()).toBe(model.date);
    expect(pdf.getPageCount()).toBeGreaterThan(0);
    expect(strFromU8(first)).toContain("/FontFile2");
    const parser = new PDFParse({ data: first });
    try {
      const { text } = await parser.getText();
      expect(text).toContain("PLANNING PREVIEW");
      expect(text.replace(/\s+/g, " ")).toContain(formatMoneyMinor(123456789, "KES", 2, "KE").replace(/\s+/g, " "));
      expect(text).toContain("0.0 years");
    } finally { await parser.destroy(); }
  });
});
