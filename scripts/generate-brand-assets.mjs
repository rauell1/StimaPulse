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
