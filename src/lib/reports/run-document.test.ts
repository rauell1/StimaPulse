import { describe, expect, it, vi } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import { PDFParse } from "pdf-parse";
import { baseFixture } from "@/domain/engine/fixtures";
import { runAuthoritativeServer } from "@/domain/engine";
import type { RunRecord } from "@/features/workspace/run-queries";
import { formatMoneyMinor, formatCurrencyAmount } from "@/lib/format";
import { sizeSystem, DEFAULT_SIZING_REQUEST } from "@/domain/sizing";
import { runAnnualSimulation } from "@/domain/annual-engine";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { buildRunDocument } from "./run-document";
import { renderWordDocument } from "./word-document";
import { renderPdfDocument } from "./pdf-document";
import { renderFigure } from "./figures";
import { createElement, isValidElement, type ReactNode } from "react";
import { ProposalDocument } from "@/features/workspace/components/proposal-document";
import { scienceFixture } from "@/domain/solar-science-fixture";
import { runEngineeringReview } from "@/features/workspace/run-engineering-review";
vi.mock("next/image", () => ({ default: ({ src, alt, width, height, className }: { src: string; alt: string; width: number; height: number; className: string }) => createElement("img", { src, alt, width, height, className }) }));

export function documentFixture(): RunRecord {
  const inputs = baseFixture();
  const outputs = runAuthoritativeServer(inputs);
  // Deliberately differ from current engine output: exports must use saved figures.
  outputs.financial.savingsYear1Minor = 123456789;
  outputs.financial.npvMinor = -9876543;
  outputs.financial.irrFrac = 0;
  outputs.financial.simplePaybackYears = 0;
  return { id: "11111111-1111-4111-8111-111111111111", scenarioId: "22222222-2222-4222-8222-222222222222", scenarioName: "Option A", siteName: "Aga Khan", countryCode: "KE", timezone: "Africa/Nairobi", organizationName: "Rauell Systems", assumptionVersion: 5, regionalDataVersions: {}, engineName: "Saved engine", engineVersion: "1.3.0", schemaVersion: inputs.schemaVersion, authority: "preview", status: "succeeded", inputs, outputs, requestedBy: "fixture", createdAt: new Date("2026-10-07T18:00:00Z"), completedAt: new Date("2026-10-07T18:01:00Z"), aiAnalysis: null };
}

describe("saved run document exports", () => {
  it("preserves the same message, chapters, prose, figures and table cells in Word and the web proposal", async () => {
    const run = documentFixture();
    run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    run.regionalDataVersions = { tariffs: "saved-version" };
    run.outputs!.solarScience = scienceFixture();
    const science = run.outputs!.solarScience;
    if (science.status === "available") {
      science.study.mode = "bifacial";
      science.study.illustration = [{x:0,y:2},{x:2,y:2.5},{x:5,y:2},{x:7,y:2.5},{x:10,y:2},{x:12,y:2.5}];
    }
    const model = buildRunDocument(run, { name: "Issuing organization", contactEmail: "contact@example.test" });
    const imageSources: string[] = [];
    const read = (node: ReactNode): string[] => {
      if (typeof node === "string" || typeof node === "number") return [String(node)];
      if (Array.isArray(node)) return node.flatMap(read);
      if (!isValidElement<{ children?: ReactNode; src?: string }>(node)) return [];
      if (typeof node.type === "function") return read((node.type as (props: unknown) => ReactNode)(node.props));
      if (node.props.src?.startsWith("data:image/png;base64")) imageSources.push(node.props.src);
      return read(node.props.children);
    };
    const web = read(await ProposalDocument({ model })).join(" ");
    const word = strFromU8(unzipSync(await renderWordDocument(model))["word/document.xml"]);
    const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
    const fragments = [model.statusMessage, model.issuer, ...model.sections.flatMap(s => [s.title, ...(s.paragraphs ?? []), ...(s.note ? [s.note] : []), ...s.rows.flat(), ...(s.tables ?? []).flatMap(t => [t.title, ...(t.rows.length ? t.columns : []), ...t.rows.flat()]), ...(s.figures ?? []).flatMap(f => [f.title, f.caption])])];
    for (const fragment of fragments) {
      for (const line of fragment.split("\n")) {
        expect(web.includes(line), `Web proposal missing: ${line}`).toBe(true);
        expect(word.includes(escape(line).replace(/&#x27;/g, "&apos;")), `Word proposal missing: ${line}`).toBe(true);
      }
    }
    // The web cover no longer repeats the system diagram; it appears once, as a numbered figure.
    expect(imageSources).toHaveLength(model.sections.flatMap(s => s.figures ?? []).length);
    const parser = new PDFParse({ data: await renderPdfDocument(model) });
    try {
      const { text } = await parser.getText();
      const compact = (s: string) => s.replace(/\s+/g, " ");
      expect(compact(text)).toContain(model.statusMessage);
      for (const section of model.sections) expect(compact(text)).toContain(section.title);
      expect(compact(text)).toContain("contact@example.test");
    } finally { await parser.destroy(); }
  }, 60_000);
  it("renders empty energy charts and rejects invalid slice values", async () => {
    const figure = { id: "empty", title: "No energy", caption: "", kind: "donut" as const, labels: [], unit: "kWh", series: [{ label: "Grid", color: "#275D4A", values: [0] }] };
    expect(Array.from((await renderFigure(figure, "275D4A")).slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    await expect(renderFigure({ ...figure, series: [{ ...figure.series[0], values: [NaN] }] }, "275D4A")).rejects.toThrow("Invalid saved chart values");
  });
  it("uses saved values, web currency formatting, zero metrics and preview status", () => {
    const run = documentFixture();
    const model = buildRunDocument(run, { name: run.organizationName });
    const rows = Object.fromEntries(model.sections.flatMap(s => s.rows));
    expect(rows["Modelled first-year saving"]).toBe(formatMoneyMinor(123456789, run.inputs.site.currency, 2, "KE"));
    expect(rows["Simple payback"]).toBe("0.0 years");
    expect(rows["Internal rate of return"]).toBe("0.0%");
    expect(rows.Status).toBe("QUICK ESTIMATE");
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
  it("generates identical real OOXML packages with escaped content and page fields", async () => {
    const run = documentFixture(); run.siteName = 'A & B <Client>';
    const model = buildRunDocument(run, { name: "Rauell Systems" });
    const first = await renderWordDocument(model);
    expect(await renderWordDocument(model)).toEqual(first);
    const parts = unzipSync(first);
    const document = strFromU8(parts["word/document.xml"]);
    expect(document).toContain("A &amp; B &lt;Client&gt;");
    expect(document).toContain("QUICK ESTIMATE");
    expect(document).toContain("0.0 years");
    expect(document).not.toContain("StimaPulse");
    expect(strFromU8(parts["word/footer1.xml"])).toContain('w:instr="PAGE"');
    expect(strFromU8(parts["word/settings.xml"])).toContain('w:autoHyphenation w:val="false"');
    const images = Object.keys(parts).filter(p => p.startsWith("word/media/") && p.endsWith(".png"));
    expect(images.length).toBeGreaterThanOrEqual(7);
    expect(document).toContain("<w:drawing>");
    expect(document).toContain("<w:tblHeader/>");
    expect(document).toContain("Hourly dispatch and charging schedules");
    expect(document).toContain('w:anchor="chapter0"');
    for (const name of images) expect(Array.from(parts[name].slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  }, 20_000);
  it("includes persisted annual, outlook, BOM and engineering details with exact chart points", () => {
    const run = documentFixture();
    run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const annualResult = runAnnualSimulation(annualizePreviewInputs(run.inputs));
    const annual = { months: annualResult.months, annual: annualResult.annual, financial: annualResult.financial, metadata: annualResult.metadata };
    run.outputs!.annual = annual;
    run.outputs!.outlook = { version: "1", days: 60, points: [], daily: Array.from({ length: 60 }, (_, n) => ({ day: n + 1, dayType: "weekday", weather: "clear", cloudinessFrac: 0, solarKwh: 100 + n, demandKwh: 200 + n, gridImportKwh: 50 + n, minSocFrac: .2, maxSocFrac: .9 })), totalSolarKwh: 1, totalDemandKwh: 2, totalGridImportKwh: 3, minSocFrac: .2, maxSocFrac: .9 };
    const model = buildRunDocument(run, { name: "Rauell Systems" });
    const figures = model.sections.flatMap(s => s.figures ?? []);
    expect(figures.find(f => f.id === "daily-power")!.series[0].values).toEqual(run.outputs!.hours.map(h => h.solarAcKw));
    expect(figures.find(f => f.id === "monthly-energy")!.series[0].values).toEqual(annual.months.map(m => m.solarKwh));
    for (const days of [7, 14, 30, 60]) {
      const figure = figures.find(f => f.id === `outlook-${days}`)!;
      expect(figure.labels).toHaveLength(days);
      expect(figure.labels[0]).toBe("1"); expect(figure.labels.at(-1)).toBe(String(days));
      expect(figure.series[0].values.at(-1)).toBe(99 + days);
    }
    const quote = model.sections.find(s => s.title === "Itemized quotation and scope")!;
    expect(quote.tables![0].rows).toHaveLength(run.inputs.engineeringSizing.bom.lineItems.length);
    expect(model.sections.find(s => s.title === "Hourly dispatch and charging schedules")!.tables![0].rows).toHaveLength(24);
    expect(model.sections.find(s => s.title === "Equipment and engineering schedule")!.tables![0].rows.length).toBeGreaterThan(0);
  });
  it("draws the saved sizing as a vector single-line diagram in the PDF proposal", async () => {
    const run = documentFixture();
    run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const model = buildRunDocument(run, { name: "Rauell Systems" });
    const [diagram] = model.sections.find(s => s.title === "Equipment and engineering schedule")!.diagrams!;
    const labels = diagram.layout.primitives.flatMap(item => item.kind === "text" ? [item.text] : []);
    expect(labels).toContain(`${run.inputs.engineeringSizing.pv.panelCount} x ${run.inputs.engineeringSizing.pv.panel.watts} W`);
    // Customer proposals carry the issuing organization, never the platform name.
    expect(labels).toContain("Rauell Systems");
    expect(labels).not.toContain("StimaPulse Studio");
    const parser = new PDFParse({ data: await renderPdfDocument(model) });
    const text = (await parser.getText()).text;
    expect(text).toContain("SINGLE-LINE DIAGRAM");
    expect(text).toContain(run.inputs.engineeringSizing.inverter.product.model);
  }, 20_000);
  it("presents the saved design assessment and sensitivity, with a vector tornado in the PDF", async () => {
    const run = documentFixture();
    run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const review = runEngineeringReview(run.inputs, run.outputs!, runAnnualSimulation(annualizePreviewInputs(run.inputs)));
    Object.assign(run.outputs!, review);
    const model = buildRunDocument(run, { name: "Rauell Systems" });
    const assessment = model.sections.find(s => s.title === "System design assessment")!;
    expect(assessment.rows[0]).toEqual(["Overall design grade", `${review.designAssessment!.grade} (${review.designAssessment!.score}/100)`]);
    expect(assessment.tables![0].rows).toHaveLength(6);
    const sensitivity = model.sections.find(s => s.title === "Sensitivity analysis")!;
    expect(sensitivity.tables![2].rows).toHaveLength(review.sensitivity!.rows.reduce((n, row) => n + row.cases.length, 0));
    expect(sensitivity.diagrams![0].layout.primitives.some(p => p.kind === "rect" && p.fill === "dc")).toBe(true);
    const text = (await new PDFParse({ data: await renderPdfDocument(model) }).getText()).text;
    expect(text).toContain("NPV sensitivity (tornado)");
    expect(text).toContain("Sub-score breakdown");
    expect(model.sections.find(s => s.title === "Assessment record and calculation provenance")!.paragraphs!.join(" ")).not.toContain("design assessment and sensitivity analysis were saved");
  }, 20_000);

  it("embeds the SLD and tornado in Word as SVG with PNG fallbacks", async () => {
    const run = documentFixture();
    run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    Object.assign(run.outputs!, runEngineeringReview(run.inputs, run.outputs!, runAnnualSimulation(annualizePreviewInputs(run.inputs))));
    const model = buildRunDocument(run, { name: "Rauell Systems" });
    const first = await renderWordDocument(model);
    expect(await renderWordDocument(model)).toEqual(first);
    const parts = unzipSync(first);
    const document = strFromU8(parts["word/document.xml"]);
    const rels = strFromU8(parts["word/_rels/document.xml.rels"]);
    const diagrams = model.sections.flatMap(s => s.diagrams ?? []);
    expect(diagrams.map(d => d.title)).toEqual(["Single-line diagram", "NPV sensitivity (tornado)"]);
    expect(document.match(/asvg:svgBlip/g)).toHaveLength(diagrams.length);
    for (const d of diagrams) expect(document).toContain(d.title);
    const svgs = Object.keys(parts).filter(p => p.endsWith(".svg"));
    expect(svgs).toHaveLength(diagrams.length);
    for (const name of svgs) {
      const svg = strFromU8(parts[name]);
      expect(svg).toContain("<svg xmlns=\"http://www.w3.org/2000/svg\"");
      expect(svg).not.toContain("<image");
      const png = parts[name.replace(/\.svg$/, ".png")];
      expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      expect(rels).toContain(`Target="media/${name.slice("word/media/".length)}"`);
    }
    expect(strFromU8(parts["[Content_Types].xml"])).toContain('Extension="svg" ContentType="image/svg+xml"');
    expect(svgs.some(name => strFromU8(parts[name]).includes("SINGLE-LINE DIAGRAM"))).toBe(true);
    // Every embedded relationship id is unique.
    const ids = [...rels.matchAll(/Id="(rId\d+)"/g)].map(m => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  }, 30_000);

  it("states that older runs carry no saved assessment instead of inventing one", () => {
    const model = buildRunDocument(documentFixture(), { name: "Rauell Systems" });
    expect(model.sections.some(s => s.title === "Sensitivity analysis" || s.title === "System design assessment")).toBe(false);
    expect(model.sections.find(s => s.title === "Assessment record and calculation provenance")!.paragraphs!.join(" ")).toContain("Recalculate to include them");
  });

  it("keeps long cover continuations ahead of paginated contents and accurate chapter numbers", async () => {
    const run = documentFixture();
    run.siteName = "Long project name ".repeat(11).slice(0, 200);
    const model = buildRunDocument(run, { name: "Long organization name ".repeat(10).slice(0, 200) });
    const diagram = model.sections.find(s => s.figures?.some(f => f.id === "system-diagram"))!;
    model.sections = Array.from({ length: 20 }, (_, n) => ({ title: `Assessment chapter ${n + 1}`, rows: [], figures: n === 0 ? diagram.figures : [] }));
    const parser = new PDFParse({ data: await renderPdfDocument(model) });
    try {
      const { pages } = await parser.getText();
      const contentsStart = pages.findIndex(p => p.text.includes("Inside this proposal"));
      const chapterStart = pages.findIndex(p => p.text.includes("CHAPTER 01"));
      expect(contentsStart).toBeGreaterThan(0);
      expect(pages.slice(0, contentsStart).map(p => p.text).join(" ")).toContain("QUICK ESTIMATE");
      const contents = pages.slice(contentsStart, chapterStart).map(p => p.text).join(" ");
      expect(contents).toContain("Contents continued");
      for (let n = 1; n <= 20; n++) {
        const chapterPage = pages.findIndex(p => p.text.includes(`CHAPTER ${String(n).padStart(2, "0")}`));
        expect(contents).toMatch(new RegExp(`Assessment chapter ${n}\\s+${chapterPage + 1}(?:\\s|$)`));
      }
      expect(pages.slice(chapterStart).every(p => !p.text.includes("Inside this proposal"))).toBe(true);
    } finally { await parser.destroy(); }
  }, 30_000);
  it("generates byte-identical PDFs with run metadata and embedded fonts", async () => {
    const model = buildRunDocument(documentFixture(), { name: "Rauell Systems" });
    const first = await renderPdfDocument(model);
    expect(await renderPdfDocument(model)).toEqual(first);
    const pdf = await PDFDocument.load(first);
    expect(pdf.getAuthor()).toBe("Rauell Systems");
    expect(pdf.getCreationDate()?.toISOString()).toBe(model.date);
    expect(pdf.getPageCount()).toBeGreaterThan(5);
    expect(strFromU8(first)).toContain("/FontFile2");
    expect(strFromU8(first)).toContain("/Subtype /Image");
    const parser = new PDFParse({ data: first });
    try {
      const { text } = await parser.getText();
      expect(text).toContain("QUICK ESTIMATE");
      expect(text.replace(/\s+/g, " ")).toContain(formatMoneyMinor(123456789, "KES", 2, "KE").replace(/\s+/g, " "));
      expect(text).toContain("0.0 years");
      expect(text).toContain("Inside this proposal");
      expect(text).toContain("Daily energy and resilience");
      expect(text).toContain("No chronological annual result is saved");
      expect(text).toContain("No multi-day series is saved");
    } finally { await parser.destroy(); }
  // This integration check renders two illustrated PDFs and parses one with PDF.js.
  // Shared CI runners need more than the default five-second unit-test budget.
  }, 30_000);
});

it("includes shared decision explanations, equipment evidence and measured channels in proposals", () => {
  const run = documentFixture(); run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
  run.outputs!.measuredReadings = { version: "1", sourceHash: "a".repeat(64), periodStart: "2026-10-01T10:00:00+03:00", periodEnd: "2026-10-01T11:00:00+03:00", readings: 3, skippedGaps: 0, metrics: [{ label: "Site consumption", actualKwh: 6, coveredHours: 1, missingReadings: 0, modelledKwh: 5 }], basis: "Saved representative-day hourly profile over the covered intervals; not weather-adjusted or an annual forecast" };
  const snapshot = JSON.stringify(run.outputs), model = buildRunDocument(run, { name: "Customer Brand" });
  expect(model.issuer).toBe("Customer Brand");
  expect(model.sections.find(s => s.title === "Decision checks before procurement")?.tables?.[0].rows.length).toBeGreaterThan(0);
  expect(model.sections.find(s => s.title === "Equipment evidence and procurement confirmation")?.tables?.[0].rows.length).toBeGreaterThan(0);
  expect(model.sections.find(s => s.title === "Measured generation and consumption")?.tables?.[0].rows[0]).toEqual(["Site consumption", "6.00", "1.00", "5.00", "0"]);
  expect(JSON.stringify(run.outputs)).toBe(snapshot);
});

describe("web proposal figures", () => {
  it("references every figure by URL instead of embedding it when a source is given", async () => {
    const run = documentFixture();
    run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    const model = buildRunDocument(run, { name: "Issuing organization", contactEmail: "contact@example.test" });
    const sources: string[] = [];
    const walk = (node: ReactNode): void => {
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (!isValidElement<{ children?: ReactNode; src?: string }>(node)) return;
      if (typeof node.type === "function") { walk((node.type as (props: unknown) => ReactNode)(node.props)); return; }
      if (node.props.src) sources.push(node.props.src);
      walk(node.props.children);
    };
    walk(await ProposalDocument({ model, figureSrc: (id) => `/figures/${id}` }));
    const ids = model.sections.flatMap((section) => section.figures ?? []).map((figure) => figure.id);
    expect(sources.some((src) => src.startsWith("data:image/png"))).toBe(false);
    for (const id of ids) expect(sources).toContain(`/figures/${id}`);
    expect(ids.every((id) => /^[A-Za-z0-9_.-]{1,80}$/.test(id))).toBe(true);
  });
});

describe("documents from runs calculated before the audited engine", () => {
  it("lead with a recalculation notice in the status and the assessment section", () => {
    const run = { ...documentFixture(), engineVersion: "1.1.0" };
    const model = buildRunDocument(run, { name: "Rauell Systems" });
    expect(model.statusMessage).toMatch(/^RECALCULATION NEEDED\. .*earlier engine \(1\.1\.0\)/);
    expect(model.sections.find(section => section.title.startsWith("Assessment"))?.note).toMatch(/Recalculate this option/);
  });
  it("carry the normal status for current runs", () => {
    expect(buildRunDocument(documentFixture(), { name: "Rauell Systems" }).statusMessage).toMatch(/^QUICK ESTIMATE/);
  });
});

