import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { layoutSld, protectiveRatingA, sldChecks, sldScore, SLD_SHEET, type SldContext } from "./sld";
import { sldToPdf, sldToSvg } from "./sld-export";

const context: SldContext = { projectName: "Kisumu <clinic> & lab", siteName: "Kisumu", gridAvailable: true, hasGenerator: false, peakLoadKw: 5, essentialLoadKw: 2.5, issuedOn: "2026-10-27" };
const texts = (sizing: ReturnType<typeof sizeSystem>, ctx = context) => layoutSld(sizing, ctx).primitives.flatMap(item => item.kind === "text" ? [item.text] : []);

describe("single-line diagram", () => {
  const sizing = sizeSystem(DEFAULT_SIZING_REQUEST);

  it("labels the sized equipment and cable results exactly", () => {
    const labels = texts(sizing).join("\n");
    expect(labels).toContain(`${sizing.pv.panelCount} x ${sizing.pv.panel.watts} W`);
    expect(labels).toContain(sizing.inverter.product.model);
    expect(labels).toContain(`${sizing.battery.nameplateKwh.toFixed(1)} kWh`);
    expect(labels).toContain(`PV string: ${sizing.cables.pvString.sizeMm2} mm²`);
    expect(labels).toContain(`DC main: ${sizing.cables.dcMain.sizeMm2} mm²`);
    expect(labels).toContain(`AC output: ${sizing.cables.acOutput.sizeMm2} mm²`);
    expect(labels).toContain("GRID PCC");
  });

  it("prints cable construction, route length and breaker poles", () => {
    const labels = texts(sizing, { ...context, runsM: { pvString: 27, dcMain: 10, acOutput: 10, battery: 3 } }).join("\n");
    expect(labels).toContain(`PV string: ${sizing.cables.pvString.sizeMm2} mm² 1C Cu H1Z2Z2-K`);
    expect(labels).toMatch(/27 m/);
    expect(labels).toContain(sizing.phase === "3P" ? "4P" : "2P");
    expect(labels).toContain("N-E LINK (TN-S)");
    expect(labels).toContain("DATA LOGGER");
  });

  it("groups checks the catalog cannot settle into one datasheet item", () => {
    const checks = sldChecks({ ...sizing, equipmentCompatibility: [
      { status: "not-assessed", message: "Exact PV voltage compatibility needs inverter limits." },
      { status: "not-assessed", message: "Battery communications compatibility needs the exact BMS protocol." },
      { status: "fail", message: "Battery voltage is outside the inverter window." },
    ] });
    const grouped = checks.filter(check => check.id === "datasheet-confirmation");
    expect(grouped).toHaveLength(1);
    expect(grouped[0].items!.length).toBeGreaterThanOrEqual(2);
    expect(grouped[0].items!.join(" ")).toContain("BMS protocol");
    expect(checks.filter(check => check.label === "Equipment compatibility").map(check => check.status)).toEqual(["fail"]);
  });

  it("lists an unassessed compatibility item once", () => {
    const details = sldChecks(sizing).map(check => check.detail.toLowerCase());
    expect(new Set(details).size).toBe(details.length);
  });

  it("keeps every primitive on the sheet", () => {
    for (const item of layoutSld(sizing, context).primitives) {
      const [x, y] = item.kind === "line" ? [Math.max(item.x1, item.x2), Math.max(item.y1, item.y2)] : item.kind === "rect" ? [item.x + item.w, item.y + item.h] : item.kind === "circle" ? [item.cx + item.r, item.cy + item.r] : [item.x, item.y];
      expect(x).toBeLessThanOrEqual(SLD_SHEET.width);
      expect(y).toBeLessThanOrEqual(SLD_SHEET.height);
    }
  });

  it("draws an off-grid generator instead of a grid connection", () => {
    const labels = texts(sizing, { ...context, gridAvailable: false, hasGenerator: true });
    expect(labels).not.toContain("GRID PCC");
    expect(labels).toContain("G");
  });

  it("rounds protective devices up to a standard frame", () => {
    expect(protectiveRatingA(17.8)).toBe(25);
    expect(protectiveRatingA(36.6)).toBe(50);
    expect(protectiveRatingA(2000)).toBe(2500);
  });

  it("scores checks and lists failures first", () => {
    const checks = sldChecks(sizing);
    expect(checks.length).toBeGreaterThan(5);
    expect(sldScore(checks)).toBeGreaterThan(0);
    const failing = sldChecks({ ...sizing, cables: { ...sizing.cables, acOutput: { ...sizing.cables.acOutput, voltageDropCompliant: false, compliant: false } } });
    expect(failing[0].status).toBe("fail");
    expect(sldScore(failing)).toBeLessThan(sldScore(checks));
    expect(sldScore([])).toBe(100);
  });

  it("exports escaped vector SVG and a one-page vector PDF", async () => {
    const layout = layoutSld(sizing, context);
    const svg = sldToSvg(layout, context.projectName);
    expect(svg).toContain("Kisumu &lt;clinic&gt; &amp; lab");
    expect(svg).not.toContain("<clinic>");
    expect(svg).not.toContain("<image");
    const pdf = await PDFDocument.load(await sldToPdf(layout, context.projectName));
    expect(pdf.getPageCount()).toBe(1);
  });
});
