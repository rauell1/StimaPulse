import { expect, it } from "vitest";
import sharp from "sharp";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";
import { normalizeOrganizationLogo } from "@/features/brand/organization-logo";
import { documentLogo } from "./organization-logo";
import { renderWordDocument } from "./word-document";
import { renderPdfDocument } from "./pdf-document";
import type { RunDocument } from "./run-document";

it("embeds the same organization PNG in Word and PDF covers", async () => {
  const bytes = await sharp({ create: { width: 80, height: 20, channels: 3, background: "green" } }).png().toBuffer();
  const dataUrl = await normalizeOrganizationLogo(bytes, "image/png");
  const logo = documentLogo(dataUrl)!;
  const model: RunDocument = { logo, issuer: "Rauell Systems", title: "Client proposal", date: "2026-10-10T00:00:00Z",
    color: "275D4A", filename: "proposal", statusMessage: "Planning preview", sections: [] };
  const word = unzipSync(await renderWordDocument(model));
  expect(Buffer.from(word["word/media/organization-logo.png"]).equals(Buffer.from(dataUrl.split(",")[1], "base64"))).toBe(true);
  expect(strFromU8(word["word/document.xml"])).toContain('cx="1828800" cy="457200"');
  expect(strFromU8(word["word/_rels/document.xml.rels"])).toContain('Target="media/organization-logo.png"');
  const pdf = await PDFDocument.load(await renderPdfDocument(model));
  const resources = pdf.getPage(0).node.Resources()!;
  const images = resources.lookup(PDFName.of("XObject"), PDFDict);
  expect(images.keys()).toHaveLength(1);
  expect(documentLogo("https://example.com/logo.png")).toBeUndefined();
  expect(documentLogo("data:image/png;base64,not-a-png")).toBeUndefined();
});
