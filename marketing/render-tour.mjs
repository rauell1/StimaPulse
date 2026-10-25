#!/usr/bin/env node
// Renders keyframe stills and video cuts from marketing/launch-tour/index.html.
//
// Usage:
//   node marketing/render-tour.mjs --stills
//   node marketing/render-tour.mjs --video --scale=0.5

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, "out", "launch-tour");

const CHAPTER_STILLS = [
  { name: "01-commercial-energy-crisis", t: 4.0 },
  { name: "02-stimapulse-mission-reveal", t: 11.0 },
  { name: "03-instant-sizing-calculator", t: 19.5 },
  { name: "04-8760h-manim-vector-simulation", t: 29.5 },
  { name: "05-solar-water-hydraulic-engine", t: 41.0 },
  { name: "06-customer-portfolio-workspace", t: 51.5 },
  { name: "07-bankable-proposal-bom-export", t: 62.5 },
  { name: "08-supplier-rfp-normalizer", t: 72.5 },
  { name: "09-ai-energy-copilot-tariff-audit", t: 81.5 },
  { name: "10-executive-roi-financial-waterfall", t: 90.5 },
  { name: "11-commercial-launch-cta", t: 98.0 },
];

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg"
};

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}

async function renderTourStills() {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined)
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(`http://127.0.0.1:${port}/launch-tour/index.html?render=1&w=1920&h=1080`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });

    for (const still of CHAPTER_STILLS) {
      const b64 = await page.evaluate((t) => {
        window.renderAt(t);
        const cvs = document.getElementById("tour-canvas");
        return cvs.toDataURL("image/png").split(",")[1];
      }, still.t);

      const filePath = path.join(OUT, `stimapulse-tour-${still.name}.png`);
      fs.writeFileSync(filePath, Buffer.from(b64, "base64"));
      console.log(`Rendered still: ${path.relative(process.cwd(), filePath)}`);
    }

    // Also render vertical (9:16) poster
    await page.evaluate(() => {
      window.resizeTour(1080, 1920);
      window.renderAt(19.5);
      return document.getElementById("tour-canvas").toDataURL("image/png").split(",")[1];
    }).then((b64) => {
      const pPath = path.join(OUT, `stimapulse-tour-vertical-poster.png`);
      fs.writeFileSync(pPath, Buffer.from(b64, "base64"));
      console.log(`Rendered vertical poster: ${path.relative(process.cwd(), pPath)}`);
    });

    await page.close();
  } finally {
    await browser.close();
    srv.close();
  }
}

renderTourStills().catch((err) => {
  console.error("Error rendering tour stills:", err);
  process.exit(1);
});
