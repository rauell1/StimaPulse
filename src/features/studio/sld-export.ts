import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { SLD_COLORS, type SldLayout, type SldPrimitive, type SldStroke, type SldTone } from "./sld";

/**
 * Vector exports of a single-line diagram layout: a standalone SVG file and
 * a PDF sheet drawn with native PDF path operators (no rasterization), plus
 * `drawSldOnPage` so report renderers can place the same drawing in a
 * proposal.
 */

const strokeColor = (stroke: SldStroke | SldTone) => SLD_COLORS[stroke];
const fillColor = (fill: "fill" | "protection" | "paper" | "bus" | undefined) =>
  fill === undefined ? "none" : fill === "bus" ? SLD_COLORS.bus : SLD_COLORS[fill];

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, character => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;", "'": "&apos;" })[character]!);
}

function svgElement(item: SldPrimitive): string {
  switch (item.kind) {
    case "line":
      return `<line x1="${item.x1}" y1="${item.y1}" x2="${item.x2}" y2="${item.y2}" stroke="${strokeColor(item.stroke)}" stroke-width="${item.width ?? 2}"${item.dashed ? ' stroke-dasharray="6 4"' : ""} stroke-linecap="square"/>`;
    case "rect":
      return `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" fill="${fillColor(item.fill)}" stroke="${strokeColor(item.stroke)}" stroke-width="${item.width ?? 1.5}"/>`;
    case "circle":
      return `<circle cx="${item.cx}" cy="${item.cy}" r="${item.r}" fill="${fillColor(item.fill)}" stroke="${strokeColor(item.stroke)}" stroke-width="1.5"/>`;
    case "text":
      return `<text x="${item.x}" y="${item.y}" font-size="${item.size}" fill="${strokeColor(item.tone ?? "ink")}"${item.bold ? ' font-weight="700"' : ""} text-anchor="${item.anchor ?? "start"}">${escapeXml(item.text)}</text>`;
  }
}

export function sldToSvg(layout: SldLayout, title: string): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}" font-family="Helvetica, Arial, sans-serif">`,
    `<title>${escapeXml(title)}</title>`,
    `<rect width="100%" height="100%" fill="${SLD_COLORS.paper}"/>`,
    ...layout.primitives.map(svgElement),
    "</svg>",
  ].join("\n");
}

const hexToRgb = (hex: string) => rgb(...([1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255) as [number, number, number]));

/** Standard 14 fonts only encode WinAnsi; keep Latin-1 and drop the rest. */
const winAnsi = (value: string) => value.replace(/[^\x20-\x7E -ÿ]/g, "");

export interface SldBox { x: number; y: number; width: number; height: number }

/**
 * Draws the layout into `box` on `page` (PDF points, origin bottom-left),
 * scaled uniformly and centred.
 */
export function drawSldOnPage(page: PDFPage, layout: SldLayout, box: SldBox, fonts: { regular: PDFFont; bold: PDFFont }, encode: (value: string) => string = winAnsi): void {
  const scale = Math.min(box.width / layout.width, box.height / layout.height);
  const offsetX = box.x + (box.width - layout.width * scale) / 2;
  const top = box.y + box.height - (box.height - layout.height * scale) / 2;
  const X = (value: number) => offsetX + value * scale;
  const Y = (value: number) => top - value * scale;
  for (const item of layout.primitives) {
    if (item.kind === "line") {
      page.drawLine({ start: { x: X(item.x1), y: Y(item.y1) }, end: { x: X(item.x2), y: Y(item.y2) }, thickness: (item.width ?? 2) * scale, color: hexToRgb(strokeColor(item.stroke)), dashArray: item.dashed ? [6 * scale, 4 * scale] : undefined });
    } else if (item.kind === "rect") {
      const fill = fillColor(item.fill);
      page.drawRectangle({ x: X(item.x), y: Y(item.y + item.h), width: item.w * scale, height: item.h * scale, borderColor: hexToRgb(strokeColor(item.stroke)), borderWidth: (item.width ?? 1.5) * scale, color: fill === "none" ? undefined : hexToRgb(fill) });
    } else if (item.kind === "circle") {
      const fill = fillColor(item.fill);
      page.drawCircle({ x: X(item.cx), y: Y(item.cy), size: item.r * scale, borderColor: hexToRgb(strokeColor(item.stroke)), borderWidth: 1.5 * scale, color: fill === "none" ? undefined : hexToRgb(fill) });
    } else {
      const font = item.bold ? fonts.bold : fonts.regular;
      const value = encode(item.text);
      const size = item.size * scale;
      const width = font.widthOfTextAtSize(value, size);
      const x = item.anchor === "middle" ? X(item.x) - width / 2 : item.anchor === "end" ? X(item.x) - width : X(item.x);
      page.drawText(value, { x, y: Y(item.y), size, font, color: hexToRgb(strokeColor(item.tone ?? "ink")) });
    }
  }
}

/** A one-page A3 landscape vector PDF of the drawing. */
export async function sldToPdf(layout: SldLayout, title: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(winAnsi(title));
  pdf.setCreator("StimaPulse Studio");
  pdf.setProducer("StimaPulse Studio");
  const page = pdf.addPage([1190.55, 841.89]);
  const fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
  drawSldOnPage(page, layout, { x: 24, y: 24, width: 1190.55 - 48, height: 841.89 - 48 }, fonts);
  return pdf.save();
}
