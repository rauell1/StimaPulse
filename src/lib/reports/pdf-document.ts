import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import type { RunDocument, DocumentTable } from "./run-document";
import { renderDocumentFigures } from "./figures";
import { drawSldOnPage } from "@/features/studio/sld-export";

let fontBytes: Promise<Buffer> | undefined;
const W = 595.28, H = 841.89, M = 48, CW = W - 2 * M;
const ink = rgb(.09, .16, .13), muted = rgb(.35, .43, .39), pale = rgb(.95, .97, .96), white = rgb(1, 1, 1);
const clean = (text: string) => text.replace(/[\u0000-\u001F\u007F\u00AD]/g, " ");
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = []; let line = "";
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

/** Branded, paginated proposal with charts, detailed appendices and deterministic metadata. */
export async function renderPdfDocument(model: RunDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create({ updateMetadata: false }); pdf.registerFontkit(fontkit);
  fontBytes ??= readFile(path.join(process.cwd(), "src/lib/reports/fonts/NotoSans-Regular.ttf"));
  const font = await pdf.embedFont(await fontBytes, { subset: true, customName: "NotoSans" });
  const date = new Date(model.date);
  pdf.setTitle(model.title); pdf.setAuthor(model.issuer); pdf.setCreator(model.issuer);
  pdf.setProducer("Proposal export template v3"); pdf.setCreationDate(date); pdf.setModificationDate(date);
  const brand = rgb(...([0, 2, 4].map(i => parseInt(model.color.slice(i, i + 2), 16) / 255) as [number, number, number]));
  const pngs = renderDocumentFigures(model), images = new Map<string, Awaited<ReturnType<typeof pdf.embedPng>>>();
  for (const [id, bytes] of pngs) images.set(id, await pdf.embedPng(bytes));
  const organizationLogo = model.logo ? await pdf.embedPng(Buffer.from(model.logo.dataUrl.split(",")[1], "base64")) : null;
  const cover = pdf.addPage([W, H]);
  let page = cover, y = H - 80, chapter = "Proposal";
  const text = (value: string, x: number, at: number, size = 10, color = ink) => page.drawText(clean(value), { x, y: at, font, size, color });
  const newPage = () => { page = pdf.addPage([W, H]); y = H - 100; };
  const ensure = (height: number) => { if (y - height < 65) newPage(); };
  const draw = (value: string, size = 10.5, heading = false, width = CW) => {
    const lines = wrap(value, font, size, width), lead = size * 1.6;
    ensure(Math.min(lines.length * lead + (heading ? 32 : 8), 620));
    for (const [index, line] of lines.entries()) {
      ensure(lead);
      const words = line.split(" ");
      if (!heading && index < lines.length - 1 && words.length > 1) {
        const gap = (width - words.reduce((sum, word) => sum + font.widthOfTextAtSize(word, size), 0)) / (words.length - 1);
        let x = M; for (const word of words) { text(word, x, y, size); x += font.widthOfTextAtSize(word, size) + gap; }
      } else text(line, M, y, size, heading ? brand : ink);
      y -= lead;
    }
    y -= heading ? 16 : 12;
  };
  const table = (data: DocumentTable) => {
    if (!data.rows.length) { draw("No entries recorded in this assessment.", 9); return; }
    const weights = data.widths ?? data.columns.map(() => 1), total = weights.reduce((a, b) => a + b, 0), widths = weights.map(w => w / total * CW);
    const size = data.columns.length > 5 ? 7.8 : 9;
    const headerLines = data.columns.map((t, n) => wrap(t, font, size, widths[n] - 14));
    const headerHeight = Math.max(...headerLines.map(a => a.length)) * 12 + 16;
    const header = () => {
      ensure(headerHeight + 30); page.drawRectangle({ x: M, y: y - headerHeight, width: CW, height: headerHeight, color: brand });
      let x = M; headerLines.forEach((lines, n) => { lines.forEach((line, k) => text(line, x + 7, y - 14 - k * 12, size, white)); x += widths[n]; }); y -= headerHeight;
    };
    header();
    data.rows.forEach((row, rowIndex) => {
      const lines = row.map((cell, n) => wrap(cell, font, size, widths[n] - 14));
      const count = Math.max(1, ...lines.map(a => a.length));
      for (let offset = 0; offset < count;) {
        const block = Math.min(count - offset, 35), height = block * 12 + 16;
        if (y - height < 65) { newPage(); header(); }
        if (rowIndex % 2 === 0) page.drawRectangle({ x: M, y: y - height, width: CW, height, color: pale });
        let x = M; lines.forEach((cells, n) => { cells.slice(offset, offset + block).forEach((line, k) => text(line, x + 7, y - 14 - k * 12, size)); x += widths[n]; });
        y -= height; offset += block;
      }
    });
    y -= 24;
  };
  // A white editorial cover: generous hierarchy, branded rule, KPI cards and a schematic.
  cover.drawRectangle({ x: 0, y: 0, width: 15, height: H, color: brand });
  y = H - 62;
  if (organizationLogo) {
    const size = organizationLogo.scale(Math.min(180 / organizationLogo.width, 65 / organizationLogo.height));
    page.drawImage(organizationLogo, { x: M, y: y - size.height, width: size.width, height: size.height });
    y -= size.height + 20;
  }
  draw(model.issuer.toUpperCase(), 14, true);
  y -= 20; draw("ENERGY & INVESTMENT PROPOSAL", 10, true);
  draw(model.title, 30, true);
  draw(`Prepared for ${model.recipient ?? "your project"}`, 13);
  draw(`Assessment date: ${model.date.slice(0, 10)}`, 10);
  const highlights = model.highlights ?? [];
  const cardWidth = (CW - 20) / Math.max(1, highlights.length);
  ensure(82);
  highlights.forEach((h, n) => {
    const x = M + n * (cardWidth + 10);
    page.drawRectangle({ x, y: y - 72, width: cardWidth, height: 72, color: pale });
    text(h.label, x + 12, y - 20, 8, muted);
    const lines = wrap(h.value, font, 13, cardWidth - 24); lines.forEach((line, k) => text(line, x + 12, y - 43 - k * 17, 13, brand));
  });
  y -= 100;
  draw(model.statusMessage, 10);
  // Reserve contents pages only after the complete cover, using the same row
  // heights as the final rendering. This keeps all chapter page numbers stable.
  const contentsGroups: { index: number; lines: string[] }[][] = [[]];
  let contentsY = H - 100 - 26 * 1.6 - 16;
  model.sections.forEach((section, index) => {
    const lines = wrap(`${String(index + 1).padStart(2, "0")}   ${section.title}`, font, 11, CW - 35);
    const height = lines.length * 18 + 32;
    if (contentsY - height < 65 && contentsGroups.at(-1)!.length) {
      contentsGroups.push([]); contentsY = H - 100 - 26 * 1.6 - 16;
    }
    contentsGroups.at(-1)!.push({ index, lines }); contentsY -= height;
  });
  const contentsPages = contentsGroups.map(() => pdf.addPage([W, H]));
  const sectionPages: number[] = [], running = new Map<number, string>();
  for (const [index, section] of model.sections.entries()) {
    chapter = section.title; newPage(); sectionPages.push(pdf.getPageCount());
    const firstPage = pdf.getPageCount();
    text(`CHAPTER ${String(index + 1).padStart(2, "0")}`, M, y, 9, muted); y -= 33;
    draw(section.title, 23, true);
    for (const p of section.paragraphs ?? []) draw(p);
    if (section.note) { draw(section.note, 9.5); }
    if (section.rows.length) table({ title: "Key figures", columns: ["Assessment detail", "Saved value"], widths: [1.15, 1], rows: section.rows });
    for (const [figureIndex, figure] of (section.figures ?? []).entries()) {
      const imageWidth = Math.min(CW, 420), imageHeight = imageWidth * 780 / 1400;
      const captionHeight = wrap(figure.caption, font, 9, CW).length * 14;
      ensure(imageHeight + captionHeight + 68);
      draw(`Figure ${index + 1}.${figureIndex + 1}  ${figure.title}`, 12, true);
      page.drawImage(images.get(figure.id)!, { x: M + (CW - imageWidth) / 2, y: y - imageHeight, width: imageWidth, height: imageHeight }); y -= imageHeight + 17;
      draw(figure.caption, 9);
    }
    for (const diagram of section.diagrams ?? []) {
      const drawingHeight = CW * diagram.layout.height / diagram.layout.width;
      ensure(drawingHeight + wrap(diagram.caption, font, 9, CW).length * 14 + 68);
      draw(diagram.title, 12, true);
      drawSldOnPage(page, diagram.layout, { x: M, y: y - drawingHeight, width: CW, height: drawingHeight }, { regular: font, bold: font }, clean); y -= drawingHeight + 17;
      draw(diagram.caption, 9);
    }
    for (const t of section.tables ?? []) { ensure(90); draw(t.title, 12, true); table(t); }
    for (let n = firstPage; n <= pdf.getPageCount(); n++) running.set(n, chapter);
  }
  // Contents populated from actual pagination, rather than guessed page numbers.
  for (const [groupIndex, entries] of contentsGroups.entries()) {
    page = contentsPages[groupIndex]; y = H - 100;
    draw(groupIndex ? "Contents continued" : "Inside this proposal", 26, true);
    for (const { index, lines } of entries) {
      for (const line of lines) { text(line, M, y, 11); y -= 18; }
      text(String(sectionPages[index]), W - M - 18, y + 18, 11, brand);
      y -= 13; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: .5, color: pale }); y -= 19;
    }
  }
  for (const [index, p] of pdf.getPages().entries()) {
    page = p;
    if (running.has(index + 1)) {
      text(wrap(model.issuer, font, 8, 235)[0] ?? model.issuer, M, H - 40, 8, muted);
      const label = running.get(index + 1) ?? "Proposal";
      const shortened = wrap(label, font, 8, 235)[0] ?? label;
      text(shortened, W - M - font.widthOfTextAtSize(shortened, 8), H - 40, 8, muted);
      p.drawLine({ start: { x: M, y: H - 53 }, end: { x: W - M, y: H - 53 }, thickness: 1, color: brand });
    }
    p.drawLine({ start: { x: M, y: 46 }, end: { x: W - M, y: 46 }, thickness: .5, color: pale });
    text(`Page ${index + 1} of ${pdf.getPageCount()}`, M, 29, 8, muted);
    const issuer = wrap(model.issuer, font, 8, 280)[0] ?? model.issuer;
    text(issuer, W - M - font.widthOfTextAtSize(issuer, 8), 29, 8, muted);
  }
  return pdf.save({ useObjectStreams: false });
}
