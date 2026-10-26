#!/usr/bin/env node
// Renders keyframe stills and video cuts from marketing/launch-tour/index.html.
//
// Usage:
//   node marketing/render-tour.mjs --stills
//   node marketing/render-tour.mjs --video --scale=0.5
//   node marketing/render-tour.mjs --all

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

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  })
);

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

function run(cmd, argv) {
  const proc = spawn(cmd, argv, { stdio: ["pipe", "ignore", "pipe"] });
  let err = "";
  proc.stderr.on("data", (d) => { err += d; });
  const done = new Promise((resolve, reject) => {
    proc.on("error", reject);
    proc.on("close", (code, signal) =>
      code === 0
        ? resolve()
        : reject(new Error(`${cmd} ${signal ? `killed by ${signal}` : `exited ${code}`}\n${err.slice(-2000)}`))
    );
  });
  return { proc, done };
}

async function renderTourStills(browser, port) {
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
}

async function renderTourVideo(browser, port) {
  const scale = Number(args.scale || 1);
  const fps = Number(args.fps || 30);
  const W = Math.round(1920 * scale / 2) * 2;
  const H = Math.round(1080 * scale / 2) * 2;

  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.goto(`http://127.0.0.1:${port}/launch-tour/index.html?render=1&w=${W}&h=${H}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });

  const duration = await page.evaluate(() => window.TOUR.duration);
  const frames = Math.round(duration * fps);
  const outFile = path.join(OUT, `stimapulse-launch-tour-landscape${scale !== 1 ? "-preview" : ""}.mp4`);

  const audioPath = path.join(ROOT, "out", "soundtrack.mp3");
  const hasAudio = fs.existsSync(audioPath);

  const ffArgs = [
    "-y",
    "-loglevel", "error",
    "-f", "image2pipe",
    "-framerate", String(fps),
    "-c:v", "mjpeg",
    "-i", "-"
  ];

  if (hasAudio) {
    ffArgs.push("-stream_loop", "-1", "-i", audioPath);
  }

  ffArgs.push(
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", String(args.crf || 23),
    "-tune", "animation",
    "-pix_fmt", "yuv420p",
    "-profile:v", "high",
    "-movflags", "+faststart"
  );

  if (hasAudio) {
    ffArgs.push("-c:a", "aac", "-b:a", "192k", "-t", String(duration), "-shortest");
  }

  ffArgs.push(outFile);

  console.log(`Rendering ${frames} frames to ${outFile}...`);
  const { proc, done } = run("ffmpeg", ffArgs);
  const t0 = Date.now();

  for (let f = 0; f < frames; f++) {
    const t = (f + 0.5) / fps;
    const b64 = await page.evaluate((currT) => {
      window.renderAt(currT);
      return document.getElementById("tour-canvas").toDataURL("image/jpeg", 0.92).split(",")[1];
    }, t);

    if (!proc.stdin.write(Buffer.from(b64, "base64"))) {
      await new Promise((r) => proc.stdin.once("drain", r));
    }

    if (f % 150 === 0 || f === frames - 1) {
      const elapsed = ((Date.now() - t0) / 1000).toFixed(0);
      console.log(`Tour video: frame ${f + 1}/${frames} (${elapsed}s)`);
    }
  }

  proc.stdin.end();
  await done;
  await page.close();
  console.log(`Successfully rendered video: ${path.relative(process.cwd(), outFile)}`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined)
  });

  try {
    if (args.video || args.all) {
      await renderTourVideo(browser, port);
    }
    if (args.stills || args.all || (!args.video && !args.all)) {
      await renderTourStills(browser, port);
    }
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
