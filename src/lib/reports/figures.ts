import { createCanvas, GlobalFonts, type SKRSContext2D } from "@napi-rs/canvas";
import path from "node:path";
import { SLD_COLORS, type SldLayout } from "@/features/studio/sld";
import type { DocumentFigure, RunDocument } from "./run-document";

const width = 1400, height = 780;
let registered = false;
function font(ctx: SKRSContext2D, size = 24) { ctx.font = `${size}px ExportNoto`; }
function compact(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Number(value.toFixed(1)).toString();
}
function arrow(ctx: SKRSContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.strokeStyle = "#78958B"; ctx.fillStyle = "#78958B"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 18 * Math.cos(angle - .4), y2 - 18 * Math.sin(angle - .4)); ctx.lineTo(x2 - 18 * Math.cos(angle + .4), y2 - 18 * Math.sin(angle + .4)); ctx.closePath(); ctx.fill();
}
function diagram(ctx: SKRSContext2D, figure: DocumentFigure, color: string) {
  const positions: Record<string, [number, number]> = { "Solar array": [70, 70], "Inverter": [540, 275], "Site demand": [1010, 275], "Battery storage": [540, 70], "Utility grid": [70, 275], "Generator": [70, 480], "EV charging": [1010, 480] };
  for (const label of figure.labels) {
    if (label === "Inverter") continue;
    const [x, y] = positions[label];
    if (label === "Site demand" || label === "EV charging") arrow(ctx, 790, 335, x, y + 60);
    else if (label === "Battery storage") { arrow(ctx, x + 100, y + 125, x + 100, 275); arrow(ctx, x + 150, 275, x + 150, y + 125); }
    else arrow(ctx, x + 250, y + 60, 540, 335);
  }
  for (const label of figure.labels) {
    const [x, y] = positions[label];
    ctx.fillStyle = label === "Inverter" ? color : "#F0F5F3"; ctx.strokeStyle = "#D8E5DE";
    ctx.beginPath(); ctx.roundRect(x, y, 250, 125, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = label === "Inverter" ? "#FFFFFF" : "#183E30"; ctx.textAlign = "center"; font(ctx, 27); ctx.fillText(label, x + 125, y + 72);
  }
  ctx.textAlign = "left"; ctx.fillStyle = "#60786C"; font(ctx, 25); ctx.fillText("A conceptual view of generation, storage and demand", 70, 725);
}

function registerFont() {
  if (registered) return;
  if (!GlobalFonts.registerFromPath(path.join(process.cwd(), "src/lib/reports/fonts/NotoSans-Regular.ttf"), "ExportNoto")) throw new Error("Export font unavailable");
  registered = true;
}

/**
 * Raster fallback of a vector drawing (single-line diagram, tornado) for
 * readers that cannot show the embedded SVG. Drawn from the same primitives
 * as the vector versions, at `scale` pixels per drawing unit.
 */
export function renderLayoutPng(layout: SldLayout, scale = 2): Uint8Array {
  registerFont();
  const canvas = createCanvas(Math.round(layout.width * scale), Math.round(layout.height * scale)), ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = SLD_COLORS.paper; ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.lineCap = "square";
  for (const item of layout.primitives) {
    if (item.kind === "line") {
      ctx.strokeStyle = SLD_COLORS[item.stroke]; ctx.lineWidth = item.width ?? 2; ctx.setLineDash(item.dashed ? [6, 4] : []);
      ctx.beginPath(); ctx.moveTo(item.x1, item.y1); ctx.lineTo(item.x2, item.y2); ctx.stroke();
    } else if (item.kind === "rect") {
      ctx.setLineDash([]);
      if (item.fill) { ctx.fillStyle = SLD_COLORS[item.fill]; ctx.fillRect(item.x, item.y, item.w, item.h); }
      ctx.strokeStyle = SLD_COLORS[item.stroke]; ctx.lineWidth = item.width ?? 1.5; ctx.strokeRect(item.x, item.y, item.w, item.h);
    } else if (item.kind === "circle") {
      ctx.setLineDash([]); ctx.beginPath(); ctx.arc(item.cx, item.cy, item.r, 0, Math.PI * 2);
      if (item.fill) { ctx.fillStyle = SLD_COLORS[item.fill]; ctx.fill(); }
      ctx.strokeStyle = SLD_COLORS[item.stroke]; ctx.lineWidth = 1.5; ctx.stroke();
    } else {
      ctx.font = `${item.bold ? "bold " : ""}${item.size}px ExportNoto`;
      ctx.fillStyle = SLD_COLORS[item.tone ?? "ink"];
      ctx.textAlign = item.anchor === "middle" ? "center" : item.anchor === "end" ? "right" : "left";
      ctx.fillText(item.text, item.x, item.y);
    }
  }
  return canvas.toBuffer("image/png");
}

/** Embedded PNG figures, drawn locally with a bundled font; no browser or remote chart service. */
export function renderFigure(figure: DocumentFigure, color: string): Uint8Array {
  registerFont();
  const canvas = createCanvas(width, height), ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, width, height); font(ctx); ctx.fillStyle = "#314B3E";
  if (figure.kind === "diagram") diagram(ctx, figure, color);
  else if (figure.kind === "layout") {
    const points = figure.points ?? [];
    if (points.length !== 6 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error("Invalid saved layout");
    const minX = Math.min(...points.map(p => p.x)) - 1, maxX = Math.max(...points.map(p => p.x)) + 1;
    const maxY = Math.max(...points.map(p => p.y)) + 1;
    const xx = (x: number) => 120 + (x - minX) / (maxX - minX) * 1150;
    const yy = (y: number) => 610 - y / maxY * 480;
    ctx.strokeStyle = "#718A7D"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(100, yy(0)); ctx.lineTo(1300, yy(0)); ctx.stroke();
    for (let row = 0; row < 3; row++) {
      const a = points[row*2], b = points[row*2+1];
      ctx.strokeStyle = color; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(xx(a.x), yy(a.y)); ctx.lineTo(xx(b.x), yy(b.y)); ctx.stroke();
      const centre = { x:(a.x+b.x)/2, y:(a.y+b.y)/2 };
      ctx.strokeStyle = "#78958B"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(xx(centre.x), yy(centre.y)); ctx.lineTo(xx(centre.x), yy(0)); ctx.stroke();
      ctx.fillStyle = "#314B3E"; font(ctx, 24); ctx.fillText(`Row ${row+1}`, xx(centre.x)-35, yy(centre.y)-35);
    }
    font(ctx, 26); ctx.fillText("Illustrative cross-section from the saved panel layout", 120, 720);
  }
  else if (figure.kind === "donut") {
    if (!figure.series.every(s => Number.isFinite(s.values[0]) && s.values[0] >= 0)) throw new Error("Invalid saved chart values");
    const total = figure.series.reduce((sum, s) => sum + s.values[0], 0);
    let angle = -Math.PI / 2;
    if (total <= 0) { ctx.strokeStyle = "#E4EAE6"; ctx.lineWidth = 100; ctx.beginPath(); ctx.arc(360, 370, 220, 0, Math.PI * 2); ctx.stroke(); }
    for (const series of figure.series) {
      if (total <= 0 || series.values[0] === 0) continue;
      const end = angle + series.values[0] / total * Math.PI * 2;
      ctx.strokeStyle = series.color; ctx.lineWidth = 100; ctx.beginPath(); ctx.arc(360, 370, 220, angle, end); ctx.stroke(); angle = end;
    }
    ctx.textAlign = "center"; ctx.fillStyle = "#183E30"; font(ctx, 46); ctx.fillText(compact(total), 360, 370); font(ctx, 26); ctx.fillText(figure.unit, 360, 414);
    ctx.textAlign = "left";
    figure.series.forEach((s, n) => { const y = 150 + n * 100; ctx.fillStyle = s.color; ctx.fillRect(730, y, 25, 25); ctx.fillStyle = "#183E30"; font(ctx, 27); ctx.fillText(s.label, 780, y + 22); font(ctx, 23); ctx.fillStyle = "#60786C"; ctx.fillText(`${s.values[0].toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${figure.unit}  /  ${total ? (s.values[0] / total * 100).toFixed(1) : "0"}%`, 780, y + 58); });
  } else {
    const plot = { x: 140, y: 105, w: 1150, h: 490 };
    const values = figure.series.flatMap(s => s.values);
    if (!values.every(Number.isFinite)) throw new Error("Invalid saved chart values");
    const min = Math.min(0, ...values), max = Math.max(1, ...values), range = max - min;
    const yy = (v: number) => plot.y + plot.h - (v - min) / range * plot.h;
    ctx.fillStyle = "#60786C"; font(ctx, 24); ctx.fillText(figure.unit, plot.x, 50);
    for (let tick = 0; tick <= 4; tick++) {
      const value = min + range * tick / 4, y = yy(value);
      ctx.strokeStyle = "#E2EAE5"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(plot.x, y); ctx.lineTo(plot.x + plot.w, y); ctx.stroke();
      ctx.fillStyle = "#60786C"; ctx.textAlign = "right"; ctx.fillText(compact(value), plot.x - 16, y + 8);
    }
    const count = figure.labels.length;
    const xx = (n: number) => plot.x + (figure.kind === "bars" ? (n + .5) / Math.max(1, count) : n / Math.max(1, count - 1)) * plot.w;
    const step = Math.max(1, Math.ceil(count / 8));
    ctx.textAlign = "center"; font(ctx, 23);
    figure.labels.forEach((label, n) => { if (n % step === 0 || n === count - 1) ctx.fillText(label, xx(n), plot.y + plot.h + 44); });
    figure.series.forEach((series, n) => {
      ctx.strokeStyle = series.color; ctx.fillStyle = series.color; ctx.lineWidth = 5;
      if (figure.kind === "line") { ctx.beginPath(); series.values.forEach((value, index) => { if (!index) ctx.moveTo(xx(index), yy(value)); else ctx.lineTo(xx(index), yy(value)); }); ctx.stroke(); }
      else { const group = plot.w / Math.max(1, count) * .75, bar = group / Math.max(1, figure.series.length); series.values.forEach((value, index) => { ctx.fillRect(xx(index) - group / 2 + n * bar, Math.min(yy(0), yy(value)), Math.max(2, bar - 3), Math.abs(yy(0) - yy(value))); }); }
    });
    let legendX = 140;
    ctx.textAlign = "left"; font(ctx, 25);
    for (const series of figure.series) { ctx.fillStyle = series.color; ctx.fillRect(legendX, 690, 28, 8); ctx.fillStyle = "#314B3E"; ctx.fillText(series.label, legendX + 40, 705); legendX += ctx.measureText(series.label).width + 95; }
    if (!count) { ctx.textAlign = "center"; ctx.fillText("No saved data available", width / 2, height / 2); }
  }
  return canvas.toBuffer("image/png");
}

export function renderDocumentFigures(model: RunDocument): Map<string, Uint8Array> {
  const images = new Map<string, Uint8Array>();
  for (const section of model.sections) for (const figure of section.figures ?? []) images.set(figure.id, renderFigure(figure, "#" + model.color));
  return images;
}
