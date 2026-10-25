#!/usr/bin/env node
// Renders every social card and the A4 flyer from marketing/social/cards.html.
//   node marketing/stills.mjs            -> marketing/out/social/*.png and flyer PDF

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, "out", "social");

// [card, size name, width, height]
const SIZES = {
  og: [1200, 630], "x-post": [1600, 900], square: [1080, 1080], feed: [1080, 1350], story: [1080, 1920],
  "linkedin-banner": [1584, 396], "x-header": [1500, 500], "facebook-cover": [1640, 624],
};
const ALL_CARDS = ["answers", "bill", "quotes", "workspace", "simulation", "water", "customers", "proposal", "copilot", "value"];
const JOBS = [
  ...["og", "x-post", "square", "feed", "story", "facebook-cover"].map((s) => ["hero", s]),
  ["hero", "linkedin-banner"], ["hero", "x-header"],
  ...["og", "square", "feed", "story"].flatMap((s) => ALL_CARDS.map((c) => [c, s])),
];

const MIME = { ".html": "text/html", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = await new Promise((resolve) => {
  const s = http.createServer((req, res) => {
    const p = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(res);
  });
  s.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${srv.address().port}/social/cards.html`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined) });
fs.mkdirSync(OUT, { recursive: true });
try {
  for (const [card, size] of JOBS) {
    const [w, h] = SIZES[size];
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(`${base}?card=${card}&w=${w}&h=${h}`);
    await page.waitForFunction(() => window.__ready === true);
    const file = path.join(OUT, `stimapulse-${card}-${size}-${w}x${h}.png`);
    await page.locator(".card").screenshot({ path: file });
    await page.close();
    console.log("wrote", path.relative(process.cwd(), file));
  }
  // A4 flyer: PNG preview and print-ready PDF
  const [fw, fh] = [1240, 1754];
  const page = await browser.newPage({ viewport: { width: fw, height: fh } });
  await page.goto(`${base}?card=flyer&w=${fw}&h=${fh}`);
  await page.waitForFunction(() => window.__ready === true);
  await page.locator(".card").screenshot({ path: path.join(OUT, "stimapulse-flyer-a4.png") });
  await page.addStyleTag({ content: "@page { size: A4; margin: 0 } html, body { background: none } .card { zoom: calc(793.7 / 1240) }" });
  await page.pdf({ path: path.join(OUT, "stimapulse-flyer-a4.pdf"), format: "A4", printBackground: true, pageRanges: "1" });
  console.log("wrote flyer PNG and PDF");
} finally {
  await browser.close(); srv.close();
}
