// Run from the repository root after editing public/logo.svg or logo-paper.svg.
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const paper = await readFile("public/logo-paper.svg");
const transparent = await readFile("public/logo.svg");
const sizes = {
  "logo.png": 512,
  "icon.png": 192,
  "icon-192x192.png": 192,
  "icon-512x512.png": 512,
  "apple-touch-icon.png": 180,
  "favicon-16x16.png": 16,
  "favicon-32x32.png": 32,
};
for (const [name, size] of Object.entries(sizes)) {
  await sharp(paper).resize(size, size).png().toFile(`public/${name}`);
}
await sharp(transparent).resize(512, 512).png().toFile("public/logo-transparent.png");
await writeFile("src/app/icon.png", await readFile("public/icon.png"));
await writeFile("src/app/apple-icon.png", await readFile("public/apple-touch-icon.png"));

// ICO supports embedded PNG frames; include both browser tab resolutions.
const frames = await Promise.all([16, 32].map((size) => sharp(paper).resize(size, size).png().toBuffer()));
const header = Buffer.alloc(6 + 16 * frames.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach((frame, index) => {
  const entry = 6 + index * 16;
  header[entry] = header[entry + 1] = [16, 32][index];
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(frame.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
});
const ico = Buffer.concat([header, ...frames]);
await writeFile("public/favicon.ico", ico);
await writeFile("src/app/favicon.ico", ico);

// Social previews use the same canonical vector mark as app icons.
const mark = transparent.toString().replace(/<svg[^>]*>/, "").replace(/<\/svg>/, "");
const social = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#F5F4ED"/>
  <g transform="translate(92 80) scale(1.4)" fill="none">${mark}</g>
  <text x="265" y="177" font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="700" letter-spacing="-2" fill="#13241F">StimaPulse</text>
  <text x="100" y="325" font-family="Arial, Helvetica, sans-serif" font-size="56" font-weight="700" letter-spacing="-1" fill="#13241F">Energy decisions, made clear.</text>
  <text x="100" y="405" font-family="Arial, Helvetica, sans-serif" font-size="27" fill="#4F5E58">Plan solar, storage, and EV infrastructure</text>
  <text x="100" y="448" font-family="Arial, Helvetica, sans-serif" font-size="27" fill="#4F5E58">with confidence across African markets.</text>
  <text x="100" y="545" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" fill="#275D4A">Solar, storage and EV charging</text>
</svg>`;
const socialPng = await sharp(Buffer.from(social)).png().toBuffer();
await writeFile("public/og-image.png", socialPng);
await writeFile("src/app/opengraph-image.png", socialPng);
