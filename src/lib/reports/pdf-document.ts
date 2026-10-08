import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import type { RunDocument } from "./run-document";

let fontBytes: Promise<Buffer> | undefined;
const pageWidth = 595.28, pageHeight = 841.89, margin = 50;
const clean = (text: string) => text.replace(/[\u0000-\u001F\u007F\u00AD]/g, " ");
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of clean(text).split(/\s+/u)) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
    if (line) { lines.push(line); line = ""; }
    for (const character of word) {
      if (line && font.widthOfTextAtSize(line + character, size) > width) { lines.push(line); line = ""; }
      line += character;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Fixed metadata and embedded font: no clock, random IDs, browser or remote assets. */
export async function renderPdfDocument(model: RunDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.registerFontkit(fontkit);
  fontBytes ??= readFile(path.join(process.cwd(), "src/lib/reports/fonts/NotoSans-Regular.ttf"));
  const font = await pdf.embedFont(await fontBytes, { subset: true, customName: "NotoSans" });
  const date = new Date(model.date);
  pdf.setTitle(model.title); pdf.setAuthor(model.issuer); pdf.setCreator(model.issuer);
  pdf.setProducer("Run document export v1"); pdf.setCreationDate(date); pdf.setModificationDate(date);
  const color = rgb(...([0, 2, 4].map(i => parseInt(model.color.slice(i, i + 2), 16) / 255) as [number, number, number]));
  let page = pdf.addPage([pageWidth, pageHeight]), y = pageHeight - margin;
  const ensure = (height: number) => {
    if (y - height < margin + 25) { page = pdf.addPage([pageWidth, pageHeight]); y = pageHeight - margin; }
  };
  const draw = (text: string, size: number, heading = false) => {
    const lines = wrap(text, font, size, pageWidth - 2 * margin);
    if (heading) ensure(Math.min(lines.length * (size + 5) + 45, pageHeight - 2 * margin));
    lines.forEach((line, index) => {
      ensure(size + 5);
      const words = line.split(" ");
      if (!heading && index < lines.length - 1 && words.length > 1) {
        const space = (pageWidth - 2 * margin - words.reduce((sum, word) => sum + font.widthOfTextAtSize(word, size), 0)) / (words.length - 1);
        let x = margin;
        for (const word of words) { page.drawText(word, { x, y, font, size }); x += font.widthOfTextAtSize(word, size) + space; }
      } else page.drawText(line, { x: margin, y, font, size, color: heading ? color : rgb(.08, .14, .12) });
      y -= size + 5;
    });
    y -= 10;
  };
  draw(model.issuer, 20, true); draw(model.title, 16, true);
  for (const section of model.sections) {
    draw(section.title, 13, true);
    for (const [label, value] of section.rows) {
      const left = wrap(label, font, 10, 210), right = wrap(value, font, 10, 255);
      const count = Math.max(left.length, right.length);
      ensure(Math.min(count * 15 + 10, pageHeight - 2 * margin - 25));
      for (let row = 0; row < count; row++) {
        ensure(15);
        if (left[row]) page.drawText(left[row], { x: margin, y, font, size: 10 });
        if (right[row]) page.drawText(right[row], { x: margin + 225, y, font, size: 10 });
        y -= 15;
      }
      y -= 6;
    }
    if (section.note) draw(section.note, 10);
    y -= 10;
  }
  for (const [index, p] of pdf.getPages().entries()) p.drawText(`Page ${index + 1} of ${pdf.getPageCount()}`, { x: margin, y: 28, font, size: 9 });
  return pdf.save({ useObjectStreams: false });
}
