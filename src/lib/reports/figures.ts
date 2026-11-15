import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { SLD_COLORS, type SldLayout } from "@/features/studio/sld";
import { readBundledFile } from "@/lib/runtime/bundled-file";
import type { DocumentFigure, RunDocument } from "./run-document";
import { EXPORT_FONT_FAMILY, svgToPng } from "./rasterize";

/*
 * Report figures are drawn as SVG and rasterised to PNG with resvg
 * (WebAssembly), so the same code runs on Node and on Cloudflare Workers.
 * Coordinates, colours and sizes match the earlier canvas drawing exactly.
 */

const width = 1400, height = 780;

function compact(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Number(value.toFixed(1)).toString();
}

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (value: number) => Number(value.toFixed(2));

type Anchor = "start" | "middle" | "end";

/** Minimal SVG writer with the drawing operations the figures use. */
class Svg {
  private parts: string[] = [];
  constructor(private w: number, private h: number, private viewW = w, private viewH = h) {}
  rect(x: number, y: number, w: number, h: number, fill: string) {
    this.parts.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"/>`);
  }
  strokeRect(x: number, y: number, w: number, h: number, stroke: string, lineWidth: number, fill = "none") {
    this.parts.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${lineWidth}"/>`);
  }
  line(x1: number, y1: number, x2: number, y2: number, stroke: string, lineWidth: number, extra = "") {
    this.parts.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${lineWidth}"${extra}/>`);
  }
  polyline(points: [number, number][], stroke: string, lineWidth: number) {
    this.parts.push(`<polyline fill="none" stroke="${stroke}" stroke-width="${lineWidth}" stroke-linejoin="miter" points="${points.map(([x, y]) => `${n(x)},${n(y)}`).join(" ")}"/>`);
  }
  polygon(points: [number, number][], fill: string) {
    this.parts.push(`<polygon fill="${fill}" points="${points.map(([x, y]) => `${n(x)},${n(y)}`).join(" ")}"/>`);
  }
  circle(cx: number, cy: number, r: number, fill: string, stroke?: string, lineWidth = 1.5) {
    this.parts.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${lineWidth}"` : ""}/>`);
  }
  /** Stroked circular arc from `start` to `end` radians, clockwise, as canvas arc() draws it. */
  arc(cx: number, cy: number, r: number, start: number, end: number, stroke: string, lineWidth: number) {
    if (end - start >= Math.PI * 2 - 1e-9) { this.circle(cx, cy, r, "none", stroke, lineWidth); return; }
    const x1 = cx + r * Math.cos(start), y1 = cy + r * Math.sin(start), x2 = cx + r * Math.cos(end), y2 = cy + r * Math.sin(end);
    const large = end - start > Math.PI ? 1 : 0;
    this.parts.push(`<path d="M ${n(x1)} ${n(y1)} A ${n(r)} ${n(r)} 0 ${large} 1 ${n(x2)} ${n(y2)}" fill="none" stroke="${stroke}" stroke-width="${lineWidth}"/>`);
  }
  roundRect(x: number, y: number, w: number, h: number, radius: number, fill: string, stroke: string) {
    this.parts.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${radius}" fill="${fill}" stroke="${stroke}"/>`);
  }
  text(value: string, x: number, y: number, size: number, fill: string, anchor: Anchor = "start", bold = false) {
    this.parts.push(`<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}"${bold ? ` font-weight="bold"` : ""}>${esc(value)}</text>`);
  }
  toString() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.viewW} ${this.viewH}" font-family="${EXPORT_FONT_FAMILY}">${this.parts.join("")}</svg>`;
  }
}

/** Measures text in the export font, as canvas measureText() did. */
let measurer: Promise<(text: string, size: number) => number> | undefined;
function textMeasurer() {
  measurer ??= readBundledFile("src/lib/reports/fonts/NotoSans-Regular.ttf").then(bytes => {
    const font = fontkit.create(bytes as unknown as Buffer);
    return (text: string, size: number) => font.layout(text).advanceWidth / font.unitsPerEm * size;
  }).catch(error => { measurer = undefined; throw error; });
  return measurer;
}

function arrow(svg: Svg, x1: number, y1: number, x2: number, y2: number) {
  svg.line(x1, y1, x2, y2, "#78958B", 5);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  svg.polygon([[x2, y2], [x2 - 18 * Math.cos(angle - .4), y2 - 18 * Math.sin(angle - .4)], [x2 - 18 * Math.cos(angle + .4), y2 - 18 * Math.sin(angle + .4)]], "#78958B");
}

function diagram(svg: Svg, figure: DocumentFigure, color: string) {
  const positions: Record<string, [number, number]> = { "Solar array": [70, 70], "Inverter": [540, 275], "Site demand": [1010, 275], "Battery storage": [540, 70], "Utility grid": [70, 275], "Generator": [70, 480], "EV charging": [1010, 480] };
  for (const label of figure.labels) {
    if (label === "Inverter") continue;
    const [x, y] = positions[label];
    if (label === "Site demand" || label === "EV charging") arrow(svg, 790, 335, x, y + 60);
    else if (label === "Battery storage") { arrow(svg, x + 100, y + 125, x + 100, 275); arrow(svg, x + 150, 275, x + 150, y + 125); }
    else arrow(svg, x + 250, y + 60, 540, 335);
  }
  for (const label of figure.labels) {
    const [x, y] = positions[label];
    svg.roundRect(x, y, 250, 125, 18, label === "Inverter" ? color : "#F0F5F3", "#D8E5DE");
    svg.text(label, x + 125, y + 72, 27, label === "Inverter" ? "#FFFFFF" : "#183E30", "middle");
  }
  svg.text("A conceptual view of generation, storage and demand", 70, 725, 25, "#60786C");
}

/**
 * Raster fallback of a vector drawing (single-line diagram, tornado) for
 * readers that cannot show the embedded SVG. Drawn from the same primitives
 * as the vector versions, at `scale` pixels per drawing unit.
 */
export async function renderLayoutPng(layout: SldLayout, scale = 2): Promise<Uint8Array> {
  const svg = new Svg(Math.round(layout.width * scale), Math.round(layout.height * scale), layout.width, layout.height);
  svg.rect(0, 0, layout.width, layout.height, SLD_COLORS.paper);
  for (const item of layout.primitives) {
    if (item.kind === "line") {
      svg.line(item.x1, item.y1, item.x2, item.y2, SLD_COLORS[item.stroke], item.width ?? 2, ` stroke-linecap="square"${item.dashed ? ` stroke-dasharray="6 4"` : ""}`);
    } else if (item.kind === "rect") {
      if (item.fill) svg.rect(item.x, item.y, item.w, item.h, SLD_COLORS[item.fill]);
      svg.strokeRect(item.x, item.y, item.w, item.h, SLD_COLORS[item.stroke], item.width ?? 1.5);
    } else if (item.kind === "circle") {
      svg.circle(item.cx, item.cy, item.r, item.fill ? SLD_COLORS[item.fill] : "none", SLD_COLORS[item.stroke], 1.5);
    } else {
      svg.text(item.text, item.x, item.y, item.size, SLD_COLORS[item.tone ?? "ink"], item.anchor ?? "start", item.bold);
    }
  }
  return svgToPng(svg.toString());
}

/** Validates a figure and returns its SVG. Throws on invalid saved data, before any rendering. */
async function figureSvg(figure: DocumentFigure, color: string): Promise<string> {
  const svg = new Svg(width, height);
  svg.rect(0, 0, width, height, "#FFFFFF");
  if (figure.kind === "diagram") diagram(svg, figure, color);
  else if (figure.kind === "layout") {
    const points = figure.points ?? [];
    if (points.length !== 6 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error("Invalid saved layout");
    const minX = Math.min(...points.map(p => p.x)) - 1, maxX = Math.max(...points.map(p => p.x)) + 1;
    const maxY = Math.max(...points.map(p => p.y)) + 1;
    const xx = (x: number) => 120 + (x - minX) / (maxX - minX) * 1150;
    const yy = (y: number) => 610 - y / maxY * 480;
    svg.line(100, yy(0), 1300, yy(0), "#718A7D", 3);
    for (let row = 0; row < 3; row++) {
      const a = points[row * 2], b = points[row * 2 + 1];
      svg.line(xx(a.x), yy(a.y), xx(b.x), yy(b.y), color, 12);
      const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      svg.line(xx(centre.x), yy(centre.y), xx(centre.x), yy(0), "#78958B", 4);
      svg.text(`Row ${row + 1}`, xx(centre.x) - 35, yy(centre.y) - 35, 24, "#314B3E");
    }
    svg.text("Illustrative cross-section from the saved panel layout", 120, 720, 26, "#314B3E");
  } else if (figure.kind === "donut") {
    if (!figure.series.every(s => Number.isFinite(s.values[0]) && s.values[0] >= 0)) throw new Error("Invalid saved chart values");
    const total = figure.series.reduce((sum, s) => sum + s.values[0], 0);
    let angle = -Math.PI / 2;
    if (total <= 0) svg.circle(360, 370, 220, "none", "#E4EAE6", 100);
    for (const series of figure.series) {
      if (total <= 0 || series.values[0] === 0) continue;
      const end = angle + series.values[0] / total * Math.PI * 2;
      svg.arc(360, 370, 220, angle, end, series.color, 100); angle = end;
    }
    svg.text(compact(total), 360, 370, 46, "#183E30", "middle");
    svg.text(figure.unit, 360, 414, 26, "#183E30", "middle");
    figure.series.forEach((s, index) => {
      const y = 150 + index * 100;
      svg.rect(730, y, 25, 25, s.color);
      svg.text(s.label, 780, y + 22, 27, "#183E30");
      svg.text(`${s.values[0].toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${figure.unit}  /  ${total ? (s.values[0] / total * 100).toFixed(1) : "0"}%`, 780, y + 58, 23, "#60786C");
    });
  } else {
    const plot = { x: 140, y: 105, w: 1150, h: 490 };
    const values = figure.series.flatMap(s => s.values);
    if (!values.every(Number.isFinite)) throw new Error("Invalid saved chart values");
    const min = Math.min(0, ...values), max = Math.max(1, ...values), range = max - min;
    const yy = (v: number) => plot.y + plot.h - (v - min) / range * plot.h;
    svg.text(figure.unit, plot.x, 50, 24, "#60786C");
    for (let tick = 0; tick <= 4; tick++) {
      const value = min + range * tick / 4, y = yy(value);
      svg.line(plot.x, y, plot.x + plot.w, y, "#E2EAE5", 2);
      svg.text(compact(value), plot.x - 16, y + 8, 24, "#60786C", "end");
    }
    const count = figure.labels.length;
    const xx = (index: number) => plot.x + (figure.kind === "bars" ? (index + .5) / Math.max(1, count) : index / Math.max(1, count - 1)) * plot.w;
    const step = Math.max(1, Math.ceil(count / 8));
    figure.labels.forEach((label, index) => { if (index % step === 0 || index === count - 1) svg.text(label, xx(index), plot.y + plot.h + 44, 23, "#60786C", "middle"); });
    figure.series.forEach((series, seriesIndex) => {
      if (figure.kind === "line") svg.polyline(series.values.map((value, index) => [xx(index), yy(value)]), series.color, 5);
      else {
        const group = plot.w / Math.max(1, count) * .75, bar = group / Math.max(1, figure.series.length);
        series.values.forEach((value, index) => svg.rect(xx(index) - group / 2 + seriesIndex * bar, Math.min(yy(0), yy(value)), Math.max(2, bar - 3), Math.abs(yy(0) - yy(value)), series.color));
      }
    });
    const measure = await textMeasurer();
    let legendX = 140;
    for (const series of figure.series) {
      svg.rect(legendX, 690, 28, 8, series.color);
      svg.text(series.label, legendX + 40, 705, 25, "#314B3E");
      legendX += measure(series.label, 25) + 95;
    }
    if (!count) svg.text("No saved data available", width / 2, height / 2, 25, "#314B3E", "middle");
  }
  return svg.toString();
}

/** Embedded PNG figures, drawn locally with a bundled font; no browser or remote chart service. */
export async function renderFigure(figure: DocumentFigure, color: string): Promise<Uint8Array> {
  return svgToPng(await figureSvg(figure, color));
}

export async function renderDocumentFigures(model: RunDocument): Promise<Map<string, Uint8Array>> {
  const images = new Map<string, Uint8Array>();
  for (const section of model.sections) for (const figure of section.figures ?? []) images.set(figure.id, await renderFigure(figure, "#" + model.color));
  return images;
}
