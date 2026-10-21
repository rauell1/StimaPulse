#!/usr/bin/env node
// Renders the StimaPulse film and stills from marketing/film/index.html.
//
// The page draws any moment with window.renderAt(t), so frames are exact and
// repeatable. Each format is rendered in its own page, in parallel, and piped
// straight into ffmpeg. The soundtrack comes from audio.mjs.
//
//   node marketing/render.mjs                    all formats + soundtrack + posters
//   node marketing/render.mjs --formats=landscape,portrait
//   node marketing/render.mjs --stills=2,14,30 --formats=landscape   PNG stills only
//   node marketing/render.mjs --scale=0.5        quick low-resolution check
//
// Needs ffmpeg and Chromium (the repo's Playwright, or CHROME_PATH).

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { buildSoundtrack } from "./audio.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, "out");
export const FORMATS = {
  landscape: { w: 1920, h: 1080, label: "16:9 YouTube, web hero, presentations, TV" },
  portrait: { w: 1080, h: 1920, label: "9:16 Reels, TikTok, Shorts, WhatsApp Status" },
  square: { w: 1080, h: 1080, label: "1:1 feed posts, LinkedIn, X" },
  feed: { w: 1080, h: 1350, label: "4:5 Instagram and Facebook feed" },
};

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const formats = (args.formats ? String(args.formats).split(",") : Object.keys(FORMATS));
const scale = Number(args.scale || 1);
const fps = Number(args.fps || 30);

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".mp3": "audio/mpeg" };
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}

async function openFilm(browser, port, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.goto(`http://127.0.0.1:${port}/film/index.html?render=1&w=${w}&h=${h}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  return page;
}
const grab = (page, t, type = "image/jpeg") => page.evaluate(([t, type]) => { window.renderAt(t); return document.getElementById("film").toDataURL(type, 0.95).split(",")[1]; }, [t, type]);

function run(cmd, argv) {
  const proc = spawn(cmd, argv, { stdio: ["pipe", "ignore", "pipe"] });
  let err = ""; proc.stderr.on("data", (d) => { err += d; });
  const done = new Promise((resolve, reject) => {
    proc.on("error", reject);
    proc.on("close", (code, signal) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${signal ? `killed by ${signal}` : `exited ${code}`}\n${err.slice(-2000)}`))));
  });
  return { proc, done };
}

async function renderVideo(browser, port, name, audio) {
  const { w, h } = FORMATS[name];
  const W = Math.round(w * scale / 2) * 2, H = Math.round(h * scale / 2) * 2;
  const page = await openFilm(browser, port, W, H);
  const duration = await page.evaluate(() => window.FILM.duration);
  const frames = Math.round(duration * fps);
  const file = path.join(OUT, `stimapulse-film-${name}${scale !== 1 ? "-preview" : ""}.mp4`);
  const ff = ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-"];
  if (audio) ff.push("-i", audio);
  ff.push("-c:v", "libx264", "-preset", "slow", "-crf", String(args.crf || 23), "-tune", "animation", "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart");
  if (audio) ff.push("-c:a", "aac", "-b:a", "192k", "-shortest");
  ff.push(file);
  const { proc, done } = run("ffmpeg", ff);
  const t0 = Date.now();
  for (let f = 0; f < frames; f++) {
    const b64 = await grab(page, (f + 0.5) / fps);
    if (!proc.stdin.write(Buffer.from(b64, "base64"))) await new Promise((r) => proc.stdin.once("drain", r));
    if (f % 150 === 0) console.log(`${name}: frame ${f}/${frames} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  proc.stdin.end(); await done; await page.close();
  console.log(`wrote ${path.relative(process.cwd(), file)}`);
  return file;
}

async function stills(browser, port, name, times) {
  const { w, h } = FORMATS[name];
  const page = await openFilm(browser, port, Math.round(w * scale), Math.round(h * scale));
  fs.mkdirSync(path.join(OUT, "stills"), { recursive: true });
  for (const t of times) {
    const f = path.join(OUT, "stills", `${name}-${String(t).replace(".", "_")}.png`);
    fs.writeFileSync(f, Buffer.from(await grab(page, t, "image/png"), "base64"));
    console.log(`wrote ${path.relative(process.cwd(), f)}`);
  }
  await page.close();
}

async function posters(browser, port) {
  // One poster frame per format, taken from the end card, for <video poster>.
  for (const name of formats) {
    const { w, h } = FORMATS[name];
    const page = await openFilm(browser, port, w, h);
    const t = await page.evaluate(() => window.FILM.duration - 0.6);
    fs.writeFileSync(path.join(OUT, `stimapulse-film-${name}-poster.jpg`), Buffer.from(await grab(page, t), "base64"));
    await page.close();
  }
}

fs.mkdirSync(OUT, { recursive: true });
const srv = await serve();
const port = srv.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined) });
try {
  if (args.stills) {
    const times = String(args.stills).split(",").map(Number);
    for (const name of formats) await stills(browser, port, name, times);
  } else {
    const audio = args.noaudio ? null : await buildSoundtrack(OUT);
    await Promise.all(formats.map((name) => renderVideo(browser, port, name, audio)));
    if (scale === 1) await posters(browser, port);
  }
} finally {
  await browser.close(); srv.close();
}
