import { strToU8, zipSync } from "fflate";
import type { RunDocument, DocumentTable } from "./run-document";
import { sldToSvg } from "@/features/studio/sld-export";
import { renderDocumentFigures, renderLayoutPng } from "./figures";

const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const xml = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u00AD]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const paragraph = (text: string, style = "Normal") => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r>${text.split("\n").map(line => `<w:t xml:space="preserve">${xml(line)}</w:t>`).join("<w:br/>")}</w:r></w:p>`;

/** Editable editorial proposal with embedded figures, genuine tables and fixed metadata. */
export async function renderWordDocument(model: RunDocument): Promise<Uint8Array> {
  const images = await renderDocumentFigures(model);
  const figureList = model.sections.flatMap(s => s.figures ?? []);
  const imageIndex = new Map(figureList.map((f, i) => [f.id, i + 10]));
  if (model.logo) {
    images.set("organization-logo", Buffer.from(model.logo.dataUrl.split(",")[1], "base64"));
    imageIndex.set("organization-logo", 9);
  }
  // Vector drawings (SLD, tornado): an SVG part for current Word, with a PNG fallback blip for older readers.
  const vectors = new Map<string, { png: number; svg: number; height: number }>();
  const svgs = new Map<string, string>();
  let relationship = 10 + figureList.length;
  for (const [sectionIndex, section] of model.sections.entries()) for (const [index, diagram] of (section.diagrams ?? []).entries()) {
    const id = `drawing-${sectionIndex + 1}-${index + 1}`;
    images.set(id, await renderLayoutPng(diagram.layout));
    svgs.set(id, sldToSvg(diagram.layout, diagram.title));
    vectors.set(id, { png: relationship++, svg: relationship++, height: Math.round(5668000 * diagram.layout.height / diagram.layout.width) });
  }
  let drawingId = 0;
  const vectorDrawing = (id: string, description: string) => {
    const vector = vectors.get(id)!; drawingId++;
    const blip = `<a:blip r:embed="rId${vector.png}"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId${vector.svg}"/></a:ext></a:extLst></a:blip>`;
    return `<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="5668000" cy="${vector.height}"/><wp:docPr id="${drawingId}" name="${xml(id)}" descr="${xml(description)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${drawingId}" name="${xml(id)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>${blip}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="5668000" cy="${vector.height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };
  const drawing = (id: string, description: string) => {
    const index = imageIndex.get(id)!; drawingId++;
    const scale = id === "organization-logo" && model.logo ? Math.min(1828800 / model.logo.width, 914400 / model.logo.height) : 0;
    const cx = scale && model.logo ? Math.round(model.logo.width * scale) : 5668000;
    const cy = scale && model.logo ? Math.round(model.logo.height * scale) : 3157900;
    return `<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${drawingId}" name="${xml(id)}" descr="${xml(description)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${drawingId}" name="${xml(id)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${index}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };
  const table = (data: DocumentTable) => {
    if (!data.rows.length) return "";
    const weights = data.widths ?? data.columns.map(() => 1), total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map(w => Math.round(w / total * 9026));
    const row = (cells: string[], header = false, alternate = false) => `<w:tr><w:trPr><w:cantSplit/>${header ? "<w:tblHeader/>" : ""}</w:trPr>${cells.map((text, n) => `<w:tc><w:tcPr><w:tcW w:w="${widths[n]}" w:type="dxa"/><w:shd w:fill="${header ? model.color : alternate ? "F2F6F3" : "FFFFFF"}"/><w:tcMar><w:top w:w="100" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${paragraph(text, header ? "TableHeader" : "Cell")}</w:tc>`).join("")}</w:tr>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="9026" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${row(data.columns, true)}${data.rows.map((r, n) => row(r, false, n % 2 === 0)).join("")}</w:tbl>${paragraph("", "Cell")}`;
  };
  const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  const cover = (model.logo ? drawing("organization-logo", `${model.issuer} logo`) : "") + paragraph(model.issuer.toUpperCase(), "Eyebrow") + paragraph("ENERGY & INVESTMENT PROPOSAL", "Eyebrow") + paragraph(model.title, "Title") + paragraph(`Prepared for ${model.recipient ?? model.title}`, "Subtitle") + paragraph(`Assessment date: ${model.date.slice(0, 10)}`, "Subtitle") + table({ title: "At a glance", columns: model.highlights?.map(h => h.label) ?? [], rows: model.highlights ? [model.highlights.map(h => h.value)] : [] }) + paragraph(model.statusMessage, "Callout");
  const contents = paragraph("Inside this proposal", "Title") + model.sections.map((s, n) => `<w:p><w:pPr><w:pStyle w:val="Contents"/></w:pPr><w:hyperlink w:anchor="chapter${n}"><w:r><w:t>${xml(`${String(n + 1).padStart(2, "0")}   ${s.title}`)}</w:t></w:r></w:hyperlink></w:p>`).join("");
  const chapters = model.sections.map((s, n) => pageBreak + `<w:p><w:pPr><w:pStyle w:val="Eyebrow"/></w:pPr><w:bookmarkStart w:id="${n}" w:name="chapter${n}"/><w:r><w:t>CHAPTER ${String(n + 1).padStart(2, "0")}</w:t></w:r><w:bookmarkEnd w:id="${n}"/></w:p>` + paragraph(s.title, "Heading1") + (s.paragraphs ?? []).map(p => paragraph(p)).join("") + (s.note ? paragraph(s.note, "Callout") : "") + table({ title: "Key figures", columns: ["Assessment detail", "Saved value"], rows: s.rows, widths: [1.1, 1] }) + (s.figures ?? []).map((f, index) => paragraph(`Figure ${n + 1}.${index + 1} · ${f.title}`, "Heading2") + drawing(f.id, f.caption) + paragraph(f.caption, "Caption")).join("") + (s.diagrams ?? []).map((d, index) => paragraph(d.title, "Heading2") + vectorDrawing(`drawing-${n + 1}-${index + 1}`, d.caption) + paragraph(d.caption, "Caption")).join("") + (s.tables ?? []).map(t => paragraph(t.title, "Heading2") + (t.rows.length ? table(t) : paragraph("No entries recorded in this assessment.", "Caption"))).join("")).join("");
  const styles = [
    ["Title", 52, model.color, "<w:keepNext/><w:spacing w:before=\"360\" w:after=\"240\"/><w:jc w:val=\"left\"/>", true],
    ["Heading1", 36, model.color, '<w:keepNext/><w:outlineLvl w:val="0"/><w:spacing w:after="240"/><w:jc w:val="left"/>', true],
    ["Heading2", 24, model.color, '<w:keepNext/><w:outlineLvl w:val="1"/><w:spacing w:before="260" w:after="120"/><w:jc w:val="left"/>', true],
    ["Eyebrow", 19, model.color, '<w:keepNext/><w:spacing w:before="240" w:after="120"/><w:jc w:val="left"/>', true],
    ["Subtitle", 23, "566D60", '<w:spacing w:after="180"/><w:jc w:val="left"/>', false],
    ["Caption", 18, "566D60", '<w:spacing w:after="240"/><w:jc w:val="left"/>', false],
    ["Contents", 24, "203C30", '<w:spacing w:after="210"/><w:jc w:val="left"/>', false],
    ["Cell", 18, "203C30", '<w:spacing w:after="40"/><w:jc w:val="left"/>', false],
    ["TableHeader", 18, "FFFFFF", '<w:spacing w:after="40"/><w:jc w:val="left"/>', true],
    ["Callout", 20, "203C30", '<w:spacing w:before="140" w:after="240"/><w:pBdr><w:left w:val="single" w:sz="18" w:space="12" w:color="' + model.color + '"/></w:pBdr><w:shd w:fill="F2F6F3"/>', false],
  ] as const;
  const parts: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="svg" ContentType="image/svg+xml"/>${[["document", "document.main"], ["styles", "styles"], ["settings", "settings"], ["footer1", "footer"], ["header1", "header"]].map(([file, type]) => `<Override PartName="/word/${file}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    "_rels/.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
    "docProps/core.xml": `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(model.title)}</dc:title><dc:creator>${xml(model.issuer)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${model.date}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${model.date}</dcterms:modified></cp:coreProperties>`,
    "word/document.xml": `<w:document ${ns}><w:body>${cover}${pageBreak}${contents}${chapters}<w:sectPr><w:headerReference w:type="default" r:id="rId4"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1250" w:right="1440" w:bottom="1250" w:left="1440" w:header="650" w:footer="650"/></w:sectPr></w:body></w:document>`,
    "word/styles.xml": `<w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="180" w:line="290" w:lineRule="auto"/><w:jc w:val="both"/><w:widowControl/><w:suppressAutoHyphens/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${styles.map(([name, size, color, properties, bold]) => `<w:style w:type="paragraph" w:styleId="${name}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr>${properties}</w:pPr><w:rPr>${bold ? "<w:b/>" : ""}<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr></w:style>`).join("")}</w:styles>`,
    "word/settings.xml": `<w:settings ${ns}><w:autoHyphenation w:val="false"/></w:settings>`,
    "word/_rels/document.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${[[1, "styles"], [2, "settings"], [3, "footer"], [4, "header"]].map(([id, type]) => `<Relationship Id="rId${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${type}${type === "footer" || type === "header" ? "1" : ""}.xml"/>`).join("")}${[...imageIndex.keys()].map(id => `<Relationship Id="rId${imageIndex.get(id)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${id}.png"/>`).join("")}${[...vectors].map(([id, vector]) => `<Relationship Id="rId${vector.png}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${id}.png"/><Relationship Id="rId${vector.svg}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${id}.svg"/>`).join("")}</Relationships>`,
    "word/header1.xml": `<w:hdr ${ns}>${paragraph(model.issuer + "  /  " + (model.recipient ?? "Proposal"), "Caption")}</w:hdr>`,
    "word/footer1.xml": `<w:ftr ${ns}><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t xml:space="preserve">${xml(model.issuer)}  ·  Page </w:t></w:r><w:fldSimple w:instr="PAGE"/><w:r><w:t xml:space="preserve"> of </w:t></w:r><w:fldSimple w:instr="NUMPAGES"/></w:p></w:ftr>`,
  };
  const entries: Record<string, [Uint8Array, { mtime: Date }]> = Object.fromEntries(Object.entries(parts).map(([key, text]) => [key, [strToU8(declaration + text), { mtime: new Date(2000, 0, 1) }]]));
  for (const [id, bytes] of images) entries[`word/media/${id}.png`] = [bytes, { mtime: new Date(2000, 0, 1) }];
  for (const [id, svg] of svgs) entries[`word/media/${id}.svg`] = [strToU8(declaration + svg), { mtime: new Date(2000, 0, 1) }];
  return zipSync(entries, { level: 6 });
}
