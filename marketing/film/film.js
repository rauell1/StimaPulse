/* StimaPulse brand film.
 *
 * One canvas, drawn as a pure function of time: window.renderAt(t) paints the
 * frame for t seconds. Every scene lays itself out from the canvas aspect ratio,
 * so the same film plays as 16:9, 9:16, 1:1, 4:5 or whatever window it lands in.
 *
 * Modes (query string):
 *   (none)                live, fills the window, loops, re-lays out on resize
 *   ?embed=1              live without the control bar (used inside the kit page)
 *   ?render=1&w=&h=       fixed size, no clock; the renderer calls renderAt(t)
 *   ?t=12.5               live but frozen at one time (for stills)
 *
 * Brand values mirror src/app/globals.css. Figures are the free calculator's
 * estimate for a typical business on the Small Commercial tariff and are shown
 * as illustrative on screen.
 */
(() => {
  "use strict";

  const C = {
    ink: "#13241f", ink2: "#0d1a16", panel: "#1b302a", paper: "#f5f4ed", surface: "#ffffff",
    soft: "#eef2ed", line: "#dce3de", muted: "#5c6b64", onInkSoft: "#b0beb8", onInkMuted: "#9fb0aa",
    acid: "#d9f95f", acidDeep: "#a8bf2a", moss: "#275d4a", mossLight: "#3f8a6e",
    solar: "#eda100", battery: "#1baf7a", grid: "#2a78d6", generator: "#eb6834", danger: "#e34948",
  };
  const SERIF = "Gelasio, Georgia, serif";
  const SANS = "Inter, 'Segoe UI', Arial, sans-serif";
  const LOGO = "M74 18H43C15 18 14 53 35 53L44 42L69 61C89 77 73 82 60 82H24";
  const FPS = 30;

  // ---------- timeline ----------
  const SCENES = [
    { id: "bill", s: 0.0, e: 4.6, draw: sBill },
    { id: "outage", s: 4.6, e: 8.2, draw: sOutage, tin: { type: "flicker", d: 0.4 } },
    { id: "logo", s: 8.2, e: 12.6, draw: sLogo, tin: { type: "iris", d: 0.75, from: "center" } },
    { id: "answers", s: 12.6, e: 18.4, draw: sAnswers, tin: { type: "push", d: 0.6, dir: "up" } },
    { id: "hourly", s: 18.4, e: 23.2, draw: sHourly, tin: { type: "wipe", d: 0.65 } },
    { id: "devices", s: 23.2, e: 27.8, draw: sDevices, tin: { type: "push", d: 0.6, dir: "left" } },
    { id: "quotes", s: 27.8, e: 31.6, draw: sQuotes, tin: { type: "iris", d: 0.6, from: "center" } },
    { id: "end", s: 31.6, e: 37.0, draw: sEnd, tin: { type: "wipe", d: 0.7 } },
  ];
  const DUR = SCENES[SCENES.length - 1].e;

  // ---------- maths ----------
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  const easeIn = (p) => p * p * p;
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const expoOut = (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
  const backOut = (p, s = 1.6) => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  // ---------- canvas + layout ----------
  const q = new URLSearchParams(location.search);
  const RENDER = q.has("render");
  const canvas = document.getElementById("film");
  const ctx = canvas.getContext("2d");
  const buf = [document.createElement("canvas"), document.createElement("canvas")];
  const bctx = buf.map((c) => c.getContext("2d"));
  let W = 1920, H = 1080, L = null, lastT = 0;

  function layout(w, h) {
    const ar = w / h;
    const mode = ar > 1.25 ? "land" : ar < 0.86 ? "port" : "square";
    const u = Math.min(w, h) / 100;
    const pad = mode === "port" ? w * 0.08 : Math.min(w, h) * 0.085;
    let text, vis;
    if (mode === "land") {
      text = { x: pad, y: h * 0.2, w: w * 0.4, h: h * 0.6 };
      vis = { x: w * 0.5, y: h * 0.13, w: w * 0.5 - pad, h: h * 0.74 };
    } else if (mode === "port") {
      const top = ar < 0.62 ? 0.12 : 0.09;
      text = { x: pad, y: h * top, w: w - 2 * pad, h: h * (ar < 0.62 ? 0.25 : 0.27) };
      vis = { x: pad, y: text.y + text.h + h * 0.04, w: w - 2 * pad, h: h * (ar < 0.62 ? 0.47 : 0.5) };
    } else {
      text = { x: pad, y: h * 0.09, w: w - 2 * pad, h: h * 0.25 };
      vis = { x: pad, y: h * 0.38, w: w - 2 * pad, h: h * 0.52 };
    }
    return { w, h, ar, mode, u, pad, text, vis, cx: w / 2, cy: h / 2 };
  }

  function resize(w, h) {
    W = Math.round(w); H = Math.round(h);
    canvas.width = W; canvas.height = H;
    for (const c of buf) { c.width = W; c.height = H; }
    L = layout(W, H);
    fitCache.clear();
  }

  // ---------- assets ----------
  const IMG = {};
  function loadImage(key, src) {
    return new Promise((res) => { const i = new Image(); i.onload = () => { IMG[key] = i; res(); }; i.onerror = () => res(); i.src = src; });
  }
  let LOGO_PATH = null, LOGO_LEN = 300, GRAIN = null;
  function prepare() {
    LOGO_PATH = new Path2D(LOGO);
    const ns = "http://www.w3.org/2000/svg";
    const p = document.createElementNS(ns, "path"); p.setAttribute("d", LOGO);
    const svg = document.createElementNS(ns, "svg"); svg.appendChild(p);
    svg.setAttribute("style", "position:absolute;width:0;height:0"); document.body.appendChild(svg);
    LOGO_LEN = p.getTotalLength() || 300; svg.remove();
    GRAIN = document.createElement("canvas"); GRAIN.width = GRAIN.height = 256;
    const g = GRAIN.getContext("2d"), d = g.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const v = hash(i * 0.37) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }

  // ---------- drawing helpers ----------
  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }
  function bg(c, color) { c.fillStyle = color; c.fillRect(0, 0, W, H); }

  function grain(c, t, alpha) {
    if (!GRAIN) return;
    const f = Math.floor(t * 12);
    c.save(); c.globalAlpha = alpha; c.globalCompositeOperation = "overlay";
    const pat = c.createPattern(GRAIN, "repeat");
    c.translate(-hash(f) * 256, -hash(f + 9) * 256); c.fillStyle = pat; c.fillRect(0, 0, W + 256, H + 256);
    c.restore();
  }
  function vignette(c, a) {
    const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }

  function drawLogo(c, x, y, size, color, p = 1, width = 14) {
    c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 100, size / 100);
    c.lineCap = "round"; c.lineJoin = "round"; c.lineWidth = width; c.strokeStyle = color;
    if (p < 1) { c.setLineDash([LOGO_LEN, LOGO_LEN]); c.lineDashOffset = LOGO_LEN * (1 - p); }
    c.stroke(LOGO_PATH); c.restore();
  }
  function wordmark(c, x, y, size, color, align = "left") {
    c.save(); c.font = `700 ${size}px ${SANS}`; c.letterSpacing = `${-size * 0.03}px`;
    c.fillStyle = color; c.textBaseline = "middle"; c.textAlign = align; c.fillText("StimaPulse", x, y); c.restore();
  }
  function bug(c, dark, a = 1) {
    const s = Math.max(22, L.u * 4.2);
    c.save(); c.globalAlpha = a;
    drawLogo(c, L.pad + s / 2, L.pad * 0.62 + s / 2, s, dark ? C.acid : C.moss);
    wordmark(c, L.pad + s * 1.2, L.pad * 0.62 + s / 2, s * 0.62, dark ? C.paper : C.ink);
    c.restore();
  }
  function footnote(c, text, dark, a = 1) {
    const s = Math.max(11, L.u * 1.35);
    c.save(); c.globalAlpha = a * 0.85; c.font = `500 ${s}px ${SANS}`; c.fillStyle = dark ? C.onInkMuted : C.muted;
    c.textAlign = L.mode === "land" ? "right" : "center"; c.textBaseline = "bottom";
    c.fillText(text, L.mode === "land" ? W - L.pad : W / 2, H - L.pad * 0.5); c.restore();
  }

  // ---------- rich text: wrap, fit, animate ----------
  // spec: { kicker, head: "Plain *accent* text|next line", sub }
  const fitCache = new Map();
  function tokens(head) {
    const out = [];
    head.split("|").forEach((line, li) => {
      if (li) out.push({ br: true });
      line.split(/(\*[^*]+\*)/).filter(Boolean).forEach((chunk) => {
        const acc = chunk.startsWith("*");
        chunk.replace(/\*/g, "").split(/(\s+)/).filter((w) => w.length && !/^\s+$/.test(w)).forEach((w) => out.push({ w, acc }));
      });
    });
    return out;
  }
  function headFont(size, acc) { return `${acc ? "italic " : ""}700 ${size}px ${SERIF}`; }
  function wrap(c, toks, size, maxW) {
    const lines = [[]]; let x = 0; const sp = size * 0.26;
    for (const t of toks) {
      if (t.br) { lines.push([]); x = 0; continue; }
      c.font = headFont(size, t.acc); c.letterSpacing = `${-size * 0.025}px`;
      const w = c.measureText(t.w).width;
      if (x > 0 && x + sp + w > maxW) { lines.push([]); x = 0; }
      const line = lines[lines.length - 1];
      line.push({ ...t, x: x ? x + sp : 0, w0: w }); x = (x ? x + sp : 0) + w;
    }
    c.letterSpacing = "0px";
    return lines.filter((l) => l.length).map((l) => ({ words: l, width: l.length ? l[l.length - 1].x + l[l.length - 1].w0 : 0 }));
  }
  function fitHead(c, spec, box) {
    const key = spec.head + box.w + "x" + box.h;
    if (fitCache.has(key)) return fitCache.get(key);
    const toks = tokens(spec.head);
    const subMax = spec.sub ? 1 : 0;
    let size = L.mode === "land" ? L.u * 9.6 : L.mode === "port" ? W * 0.092 : W * 0.072;
    let res;
    for (let i = 0; i < 40; i++) {
      const lines = wrap(c, toks, size, box.w);
      const lh = size * 1.04;
      const subSize = Math.max(13, size * 0.3);
      const total = lines.length * lh + (spec.kicker ? size * 0.55 : 0) + subMax * (subSize * 1.45 * 2 + size * 0.35);
      res = { size, lh, lines, subSize };
      if (total <= box.h && lines.every((l) => l.width <= box.w)) break;
      size *= 0.94;
    }
    fitCache.set(key, res); return res;
  }
  function wrapPlain(c, text, maxW) {
    const words = text.split(" "); const lines = []; let cur = "";
    for (const w of words) { const t = cur ? cur + " " + w : w; if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur); return lines;
  }
  // Draw headline block, revealing line by line from lt. Returns bottom y.
  function headline(c, spec, lt, dark, box = L.text, opts = {}) {
    const f = fitHead(c, spec, box);
    const align = opts.align || (L.mode === "land" ? "left" : "center");
    const ink = dark ? C.paper : C.ink, acc = dark ? C.acid : C.moss;
    const subLines = (() => { if (!spec.sub) return []; c.font = `400 ${f.subSize}px ${SANS}`; return wrapPlain(c, spec.sub, box.w * (L.mode === "land" ? 0.95 : 1)); })();
    const kick = spec.kicker ? f.size * 0.55 : 0;
    const blockH = kick + f.lines.length * f.lh + (subLines.length ? f.size * 0.35 + subLines.length * f.subSize * 1.45 : 0);
    let y = L.mode === "land" ? box.y + (box.h - blockH) / 2 : box.y + (box.h - blockH) * (opts.vtop ? 0 : 0.5);
    const xFor = (w) => (align === "left" ? box.x : box.x + (box.w - w) / 2);
    const t0 = opts.delay ?? 0.15;
    if (spec.kicker) {
      const p = easeOut(seg(lt, t0, t0 + 0.5)); const ks = Math.max(11, f.size * 0.2);
      c.save(); c.globalAlpha = p; c.font = `700 ${ks}px ${SANS}`; c.letterSpacing = `${ks * 0.16}px`;
      const label = spec.kicker.toUpperCase(); const kw = c.measureText(label).width + ks * 1.3;
      const kx = xFor(kw);
      c.fillStyle = C.acid; c.beginPath(); c.arc(kx + ks * 0.35, y + ks * 0.55, ks * 0.32, 0, Math.PI * 2); c.fill();
      c.fillStyle = dark ? C.acid : C.moss; c.textBaseline = "middle"; c.fillText(label, kx + ks * 1.3, y + ks * 0.58 + (1 - p) * ks);
      c.restore();
      y += kick;
    }
    f.lines.forEach((line, i) => {
      const p = expoOut(seg(lt, t0 + 0.12 + i * 0.13, t0 + 0.12 + i * 0.13 + 0.8));
      const x0 = xFor(line.width);
      c.save(); c.beginPath(); c.rect(box.x - f.size, y - f.size * 0.1, box.w + f.size * 2, f.lh * 1.12); c.clip();
      const dy = (1 - p) * f.lh * 1.25;
      for (const w of line.words) {
        c.font = headFont(f.size, w.acc); c.letterSpacing = `${-f.size * 0.025}px`;
        c.fillStyle = w.acc ? acc : ink; c.textBaseline = "alphabetic";
        c.fillText(w.w, x0 + w.x, y + f.size * 0.84 + dy);
      }
      c.restore(); y += f.lh;
    });
    if (subLines.length) {
      y += f.size * 0.35;
      const p = easeOut(seg(lt, t0 + 0.45 + f.lines.length * 0.1, t0 + 1.2 + f.lines.length * 0.1));
      c.save(); c.globalAlpha = p; c.font = `400 ${f.subSize}px ${SANS}`; c.fillStyle = dark ? C.onInkSoft : C.muted; c.textBaseline = "top";
      subLines.forEach((s) => { c.textAlign = "left"; const w = c.measureText(s).width; c.fillText(s, xFor(w), y + (1 - p) * 10); y += f.subSize * 1.45; });
      c.restore();
    }
    return y;
  }

  // Fit a visual of aspect `ar` into rect r (contain), returns {x,y,w,h}
  function contain(r, ar, scale = 1) {
    let w = r.w * scale, h = w / ar;
    if (h > r.h * scale) { h = r.h * scale; w = h * ar; }
    return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
  }

  // ---------- scene 1: the bill climbs ----------
  const BILLS = [38200, 41500, 40100, 46800, 51900, 54300, 60000];
  function billCard(c, x, y, w, h, amount, p, shake = 0) {
    const s = w / 100;
    c.save(); c.translate(x + w / 2 + shake, y + h / 2); c.rotate(-0.035 + shake * 0.002); c.translate(-w / 2, -h / 2);
    c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = s * 8; c.shadowOffsetY = s * 3;
    rr(c, 0, 0, w, h, s * 3); c.fillStyle = C.paper; c.fill(); c.shadowColor = "transparent";
    c.fillStyle = C.ink; c.font = `700 ${s * 5.2}px ${SANS}`; c.textBaseline = "top"; c.fillText("Electricity bill", s * 7, s * 7);
    c.font = `500 ${s * 3.4}px ${SANS}`; c.fillStyle = C.muted; c.fillText("Small Commercial  ·  monthly", s * 7, s * 14);
    c.fillStyle = C.line; for (let i = 0; i < 4; i++) { c.fillRect(s * 7, s * (24 + i * 6), s * (60 - hash(i) * 22), s * 2); c.fillRect(s * 78, s * (24 + i * 6), s * 15, s * 2); }
    c.fillStyle = C.muted; c.font = `600 ${s * 3.4}px ${SANS}`; c.fillText("AMOUNT DUE", s * 7, h - s * 32);
    c.fillStyle = C.ink; c.font = `700 ${s * 11}px ${SERIF}`; c.letterSpacing = `${-s * 0.3}px`;
    c.fillText("KES " + fmt(amount), s * 7, h - s * 26);
    // mini bars: last 7 months
    const bw = s * 6, base = h - s * 6, mx = Math.max(...BILLS);
    BILLS.forEach((b, i) => {
      const k = easeOut(seg(p, i * 0.08, i * 0.08 + 0.4));
      const bh = (b / mx) * s * 8 * k;
      c.fillStyle = i === BILLS.length - 1 ? C.danger : C.line; rr(c, s * 7 + i * (bw + s * 2), base - bh, bw, bh, s); c.fill();
    });
    c.restore();
  }
  function sBill(c, lt) {
    bg(c, C.ink);
    // rising bill line across the frame
    const pts = 60, p = ease(seg(lt, 0.2, 3.6));
    c.save(); c.lineWidth = Math.max(2, L.u * 0.5); c.strokeStyle = C.danger; c.lineJoin = "round";
    c.shadowColor = C.danger; c.shadowBlur = L.u * 2.5; c.beginPath();
    for (let i = 0; i <= pts * p; i++) {
      const x = (i / pts) * W, k = i / pts;
      const y = H * (0.86 - 0.42 * Math.pow(k, 1.6)) + Math.sin(i * 1.7) * L.u * 1.4 * (1 - k * 0.3);
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.stroke(); c.restore();
    c.save(); c.globalAlpha = 0.07; c.strokeStyle = C.paper; c.lineWidth = 1;
    for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, (H * i) / 6); c.lineTo(W, (H * i) / 6); c.stroke(); }
    c.restore();
    const r = contain(L.vis, 0.78, L.mode === "land" ? 0.86 : 0.92);
    const amt = lerp(38200, 60000, ease(seg(lt, 0.6, 3.4)));
    const enter = backOut(seg(lt, 0.05, 0.9), 1.2);
    const shake = lt > 3.2 && lt < 3.7 ? Math.sin(lt * 90) * L.u * 0.5 * (1 - seg(lt, 3.2, 3.7)) : 0;
    c.save(); c.globalAlpha = clamp(enter * 1.5); c.translate(0, (1 - enter) * H * 0.25);
    billCard(c, r.x, r.y, r.w, r.h, amt, seg(lt, 0.3, 2.6), shake); c.restore();
    headline(c, { kicker: "Every month", head: "The power bill|keeps *climbing.*" }, lt, true);
    footnote(c, "Illustrative bill for a small commercial business", true, seg(lt, 1, 1.6));
    vignette(c, 0.45);
  }

  // ---------- scene 2: the grid goes down ----------
  function generator(c, x, y, s, lt) {
    const jig = Math.sin(lt * 70) * s * 0.012;
    c.save(); c.translate(x, y + jig);
    rr(c, -s * 0.5, -s * 0.3, s, s * 0.52, s * 0.06); c.fillStyle = C.generator; c.fill();
    rr(c, -s * 0.42, -s * 0.22, s * 0.46, s * 0.36, s * 0.04); c.fillStyle = "#c4521f"; c.fill();
    c.fillStyle = C.ink2; for (let i = 0; i < 5; i++) c.fillRect(-s * 0.38, -s * 0.17 + i * s * 0.065, s * 0.38, s * 0.03);
    c.fillStyle = "#2a2a2a"; c.fillRect(s * 0.2, -s * 0.45, s * 0.1, s * 0.16);
    c.fillStyle = "#3a3a3a"; rr(c, -s * 0.46, s * 0.22, s * 0.16, s * 0.1, s * 0.03); c.fill(); rr(c, s * 0.3, s * 0.22, s * 0.16, s * 0.1, s * 0.03); c.fill();
    // smoke puffs, deterministic
    for (let i = 0; i < 9; i++) {
      const life = ((lt * 0.9 + i / 9) % 1);
      const px = s * 0.25 + Math.sin(i * 3 + life * 4) * s * 0.1 + life * s * 0.25;
      const py = -s * 0.5 - life * s * 0.55;
      c.globalAlpha = (1 - life) * 0.35; c.fillStyle = "#8a958f";
      c.beginPath(); c.arc(px, py, s * (0.06 + life * 0.16), 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  function ecgY(k) { // heartbeat shape over 0..1, centred near k=0.5
    const d = k - 0.5;
    if (Math.abs(d) > 0.08) return 0;
    if (d < -0.04) return Math.sin((d + 0.08) / 0.04 * Math.PI) * 0.12;
    if (d < -0.01) return -((d + 0.04) / 0.03) * 1.0;
    if (d < 0.02) return -1 + ((d + 0.01) / 0.03) * 1.7;
    return 0.7 * (1 - (d - 0.02) / 0.06);
  }
  function sOutage(c, lt) {
    bg(c, C.ink2);
    // dying city lights / windows that flicker out
    const cols = L.mode === "land" ? 22 : 12, rows = 5;
    const ww = W / cols, base = H * (L.mode === "land" ? 0.98 : 0.94);
    for (let i = 0; i < cols; i++) {
      const bh = H * (0.12 + hash(i) * 0.22);
      c.fillStyle = "#0a1411"; c.fillRect(i * ww, base - bh, ww - 2, bh);
      for (let r = 0; r < rows; r++) for (let k = 0; k < 2; k++) {
        const off = 0.15 + hash(i * 7 + r * 3 + k) * 0.5;
        if (lt < off) { c.fillStyle = "rgba(237,161,0,.55)"; c.fillRect(i * ww + ww * (0.2 + k * 0.4), base - bh + bh * (0.12 + r * 0.17), ww * 0.22, bh * 0.07); }
      }
    }
    const gs = Math.min(L.vis.w, L.vis.h) * 0.62;
    const gp = backOut(seg(lt, 0.7, 1.4), 1.4);
    c.save(); c.globalAlpha = clamp(gp * 2); c.translate(0, (1 - gp) * gs * 0.3);
    generator(c, L.vis.x + L.vis.w / 2, L.vis.y + L.vis.h * (L.mode === "land" ? 0.55 : 0.5), gs, lt); c.restore();
    // fuel cost ticker
    const fp = seg(lt, 1.2, 2.9);
    if (fp > 0) {
      const fs = Math.max(14, L.u * 3);
      c.save(); c.globalAlpha = easeOut(fp) * (1 - seg(lt, 2.9, 3.1)); c.font = `700 ${fs}px ${SANS}`; c.fillStyle = C.generator; c.textAlign = "center";
      c.fillText("Diesel  −KES " + fmt(lerp(0, 18400, ease(fp))), L.vis.x + L.vis.w / 2, L.vis.y + L.vis.h * (L.mode === "land" ? 0.92 : 0.95)); c.restore();
    }
    headline(c, { kicker: "Then the grid goes down", head: "And the generator|*burns cash.*" }, lt - 0.3, true);
    // heartbeat pulse runs across and comes to rest at the centre: the logo is born from it
    const pp = seg(lt, 2.75, 3.55);
    if (pp > 0) {
      c.save(); c.globalAlpha = 0.92; c.fillStyle = C.ink2; c.globalAlpha = easeIn(pp) * 0.9; c.fillRect(0, 0, W, H); c.restore();
      const head = easeOut(pp) * W, amp = Math.min(W, H) * 0.16;
      c.save(); c.lineWidth = Math.max(3, L.u * 0.7); c.strokeStyle = C.acid; c.shadowColor = C.acid; c.shadowBlur = L.u * 3; c.lineJoin = "round"; c.lineCap = "round";
      c.beginPath();
      for (let x = Math.max(0, head - W * 0.55); x <= head; x += 3) { const y = H / 2 + ecgY(x / W) * amp; if (x === Math.max(0, head - W * 0.55)) c.moveTo(x, y); else c.lineTo(x, y); }
      c.stroke(); c.restore();
    }
    vignette(c, 0.5);
  }

  // ---------- scene 3: logo reveal ----------
  function sLogo(c, lt) {
    bg(c, C.paper);
    const s = Math.min(W, H) * (L.mode === "land" ? 0.26 : 0.3);
    const settle = ease(seg(lt, 1.6, 2.3));
    const ly = lerp(H * 0.5, H * (L.mode === "land" ? 0.36 : 0.34), settle);
    const pulse = 1 + Math.sin(seg(lt, 1.1, 1.5) * Math.PI) * 0.06;
    // acid halo that breathes with the beat
    c.save(); c.globalAlpha = 0.55 * seg(lt, 0.3, 1); c.fillStyle = C.acid;
    c.beginPath(); c.arc(W / 2, ly, s * 0.62 * (1 + Math.sin(lt * Math.PI * 2 / 0.6) * 0.015) * pulse, 0, Math.PI * 2); c.fill(); c.restore();
    drawLogo(c, W / 2, ly, s * pulse, C.moss, easeOut(seg(lt, 0.05, 1.15)));
    // wordmark + tagline under it
    const wp = expoOut(seg(lt, 1.8, 2.6));
    const ws = Math.min(W * 0.13, s * 0.52);
    c.save(); c.globalAlpha = wp; wordmark(c, W / 2, ly + s * 0.92 + (1 - wp) * ws * 0.4, ws, C.ink, "center"); c.restore();
    const box = { x: L.pad, y: ly + s * 0.92 + ws * 0.85, w: W - 2 * L.pad, h: H - (ly + s * 0.92 + ws * 0.85) - L.pad * 0.8 };
    const spec = { head: "Energy decisions, *made simple.*", sub: "Solar, backup power and EV charging for Kenyan businesses." };
    headline(c, spec, lt - 2.2, false, box, { align: "center", vtop: true });
  }

  // ---------- scene 4: one bill in, four answers out ----------
  const ANSWERS = [
    { k: "Solar array", v: "16.74 kWp", d: "27 × 620 W panels", col: C.solar },
    { k: "Inverter", v: "15 kW", d: "Hybrid, with battery", col: C.grid },
    { k: "Battery", v: "6.0 kWh", d: "Usable backup", col: C.battery },
    { k: "Savings", v: "KES 49,932", d: "Estimated, per month", col: C.acidDeep },
  ];
  function card(c, x, y, w, h, a, p, hi) {
    const s = Math.min(w, h * 1.6) / 100;
    c.save(); c.globalAlpha = clamp(p * 1.4);
    c.translate(x + w / 2, y + h / 2); const sc = 0.82 + 0.18 * backOut(p, 1.8); c.scale(sc, sc); c.translate(-w / 2, -h / 2);
    c.shadowColor = "rgba(19,36,31,.14)"; c.shadowBlur = s * 6; c.shadowOffsetY = s * 2;
    rr(c, 0, 0, w, h, s * 5); c.fillStyle = hi ? C.ink : C.surface; c.fill(); c.shadowColor = "transparent";
    c.fillStyle = a.col; rr(c, 0, 0, w, s * 2.2, s * 1); c.fill();
    c.textBaseline = "top"; c.fillStyle = hi ? C.acid : C.muted; c.font = `700 ${s * 5.4}px ${SANS}`; c.letterSpacing = `${s * 0.6}px`;
    c.fillText(a.k.toUpperCase(), s * 8, s * 10);
    c.letterSpacing = "0px"; c.fillStyle = hi ? C.paper : C.ink;
    let vs = s * 15; c.font = `700 ${vs}px ${SERIF}`; while (c.measureText(a.v).width > w - s * 14 && vs > 8) { vs *= 0.94; c.font = `700 ${vs}px ${SERIF}`; }
    c.fillText(a.v, s * 8, h * 0.42);
    c.fillStyle = hi ? C.onInkSoft : C.muted; c.font = `500 ${s * 5.2}px ${SANS}`; c.fillText(a.d, s * 8, h - s * 15);
    c.restore();
  }
  function sAnswers(c, lt) {
    bg(c, C.paper); bug(c, false, seg(lt, 0.2, 0.6));
    headline(c, { kicker: "Free calculator", head: "One bill in.|*Four answers* out.", sub: "Solar size, backup, savings and payback in about a minute." }, lt, false);
    const v = L.vis;
    // the bill chip feeds a pulse into the grid of cards
    const chipH = Math.max(34, Math.min(v.h * 0.13, L.u * 7));
    const chipW = Math.min(v.w * 0.78, chipH * 7.2);
    const cx = v.x + v.w / 2, chipY = v.y;
    const cp = backOut(seg(lt, 0.3, 0.9), 1.4);
    c.save(); c.globalAlpha = clamp(cp * 1.5); c.translate(0, (1 - cp) * -chipH);
    rr(c, cx - chipW / 2, chipY, chipW, chipH, chipH / 2); c.fillStyle = C.ink; c.fill();
    c.font = `600 ${chipH * 0.36}px ${SANS}`; c.fillStyle = C.paper; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("Monthly bill  KES 60,000", cx, chipY + chipH / 2); c.restore();
    const gy = chipY + chipH * 1.6, gh = v.h - (gy - v.y) - chipH * 1.2, gap = Math.max(10, L.u * 1.6);
    const cw = (v.w - gap) / 2, ch = (gh - gap) / 2;
    // connector pulse
    const lp = seg(lt, 0.8, 1.3);
    c.save(); c.strokeStyle = C.moss; c.lineWidth = Math.max(2, L.u * 0.35); c.setLineDash([6, 6]); c.globalAlpha = 0.6;
    c.beginPath(); c.moveTo(cx, chipY + chipH); c.lineTo(cx, lerp(chipY + chipH, gy, lp)); c.stroke(); c.restore();
    ANSWERS.forEach((a, i) => {
      const p = seg(lt, 1.0 + i * 0.22, 1.7 + i * 0.22);
      card(c, v.x + (i % 2) * (cw + gap), gy + Math.floor(i / 2) * (ch + gap), cw, ch, a, p, i === 3 && lt > 2.6);
    });
    // payback pill
    const pp = backOut(seg(lt, 2.9, 3.5), 2);
    if (pp > 0) {
      const ph = chipH, pw = Math.min(v.w * 0.86, ph * 8.4), py = gy + gh + ph * 0.25;
      c.save(); c.translate(cx, py + ph / 2); c.scale(pp, pp);
      rr(c, -pw / 2, -ph / 2, pw, ph, ph / 2); c.fillStyle = C.acid; c.fill();
      c.fillStyle = C.ink; c.font = `700 ${ph * 0.38}px ${SANS}`; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("Pays back in about 3.7 years", 0, 1); c.restore();
    }
    footnote(c, "Illustrative: the free calculator's estimate for a typical Small Commercial business", false, seg(lt, 1.5, 2));
  }

  // ---------- scene 5: hour by hour ----------
  const HOURS = (() => {
    const load = [], solar = [], batt = [], grid = [], soc = [];
    let s = 0.3; const cap = 6;
    for (let h = 0; h < 24; h++) {
      const day = h >= 7 && h <= 18;
      const l = (day ? 12 + 3 * Math.sin(((h - 7) / 11) * Math.PI) : 4.5) + (h === 19 || h === 20 ? 3 : 0);
      const sol = Math.max(0, 13.2 * Math.sin(((h - 6) / 13) * Math.PI));
      let used = Math.min(sol, l), surplus = sol - used, need = l - used, b = 0;
      if (surplus > 0) { const ch = Math.min(surplus, (1 - s) * cap); s += ch / cap; }
      else if (need > 0 && h >= 17) { b = Math.min(need, s * cap - 0.1 * cap, 3); b = Math.max(0, b); s -= b / cap; need -= b; }
      load.push(l); solar.push(used); batt.push(b); grid.push(Math.max(0, need)); soc.push(s);
    }
    return { load, solar, batt, grid, soc };
  })();
  function sHourly(c, lt) {
    const dayK = clamp(seg(lt, 0.3, 4.2));
    bg(c, C.ink);
    headline(c, { kicker: "Full assessment", head: "Worked out|*hour by hour.*", sub: "Your bills, tariff and outages, modelled for a full year and saved as a report." }, lt, true);
    const v = L.vis, pad = Math.max(12, L.u * 2.4);
    const r = { x: v.x, y: v.y + v.h * 0.08, w: v.w, h: v.h * 0.84 };
    rr(c, r.x, r.y, r.w, r.h, L.u * 2.2); c.fillStyle = C.panel; c.fill();
    const g = { x: r.x + pad, y: r.y + pad * 3.2, w: r.w - pad * 2, h: r.h - pad * 5.2 };
    const max = 20, X = (h) => g.x + (h / 23) * g.w, Y = (kw) => g.y + g.h - (kw / max) * g.h;
    // sun arc above the chart
    const sunH = 6 + dayK * 13;
    c.save(); c.globalAlpha = sunH > 6 && sunH < 19 ? 1 : 0.3;
    const sx = X(clamp(sunH, 0, 23)), sy = g.y + g.h * 0.08 + Math.pow(((sunH - 12.5) / 6.5), 2) * g.h * 0.18;
    c.fillStyle = C.solar; c.shadowColor = C.solar; c.shadowBlur = L.u * 3; c.beginPath(); c.arc(sx, sy, Math.max(6, L.u * 1.4), 0, Math.PI * 2); c.fill(); c.restore();
    // gridlines
    c.save(); c.strokeStyle = "rgba(255,255,255,.08)"; c.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { c.beginPath(); c.moveTo(g.x, Y((k * max) / 4)); c.lineTo(g.x + g.w, Y((k * max) / 4)); c.stroke(); } c.restore();
    // stacked areas, revealed by the sweep
    const reveal = g.x + g.w * dayK;
    c.save(); c.beginPath(); c.rect(g.x - 2, g.y - L.u * 6, reveal - g.x + 2, g.h + L.u * 8); c.clip();
    const layers = [["solar", C.solar], ["batt", C.battery], ["grid", C.grid]];
    const acc = new Array(24).fill(0);
    for (const [key, col] of layers) {
      c.beginPath();
      for (let h = 0; h < 24; h++) { const y = Y(acc[h] + HOURS[key][h]); if (h) c.lineTo(X(h), y); else c.moveTo(X(h), y); }
      for (let h = 23; h >= 0; h--) c.lineTo(X(h), Y(acc[h]));
      c.closePath(); c.fillStyle = col; c.globalAlpha = 0.9; c.fill();
      for (let h = 0; h < 24; h++) acc[h] += HOURS[key][h];
    }
    c.globalAlpha = 1; c.strokeStyle = C.paper; c.lineWidth = Math.max(2, L.u * 0.4); c.setLineDash([L.u, L.u * 0.8]);
    c.beginPath(); for (let h = 0; h < 24; h++) { const y = Y(HOURS.load[h]); if (h) c.lineTo(X(h), y); else c.moveTo(X(h), y); } c.stroke();
    c.restore();
    // sweep head
    c.save(); c.strokeStyle = C.acid; c.lineWidth = 2; c.globalAlpha = dayK < 1 ? 0.9 : 0; c.beginPath(); c.moveTo(reveal, g.y); c.lineTo(reveal, g.y + g.h); c.stroke(); c.restore();
    // axis + legend
    const fs = Math.max(10, L.u * 1.5);
    c.save(); c.font = `600 ${fs}px ${SANS}`; c.fillStyle = C.onInkMuted; c.textBaseline = "top";
    ["00:00", "06:00", "12:00", "18:00", "23:00"].forEach((t, i) => { c.textAlign = i === 0 ? "left" : i === 4 ? "right" : "center"; c.fillText(t, X([0, 6, 12, 18, 23][i]), g.y + g.h + fs * 0.6); });
    c.textAlign = "left"; c.fillStyle = C.paper; c.font = `700 ${fs * 1.15}px ${SANS}`; c.fillText("A business day, hour by hour", r.x + pad, r.y + pad * 0.9);
    const items = [["Solar", C.solar], ["Battery", C.battery], ["Grid", C.grid], ["Demand", C.paper]];
    let lx = r.x + pad; const ly = r.y + pad * 0.9 + fs * 1.8; c.font = `600 ${fs}px ${SANS}`;
    items.forEach(([n, col]) => { c.fillStyle = col; c.fillRect(lx, ly + fs * 0.2, fs * 0.8, fs * 0.8); c.fillStyle = C.onInkSoft; c.fillText(n, lx + fs * 1.2, ly); lx += c.measureText(n).width + fs * 2.6; });
    c.restore();
    // battery state of charge badge
    const hIdx = Math.min(23, Math.floor(dayK * 23));
    const bs = Math.max(26, L.u * 4.6), bx = r.x + r.w - pad - bs * 2.3, by = r.y + pad * 0.7;
    c.save(); rr(c, bx, by, bs * 2, bs, bs * 0.18); c.strokeStyle = C.onInkSoft; c.lineWidth = 2; c.stroke();
    c.fillStyle = C.battery; rr(c, bx + 4, by + 4, (bs * 2 - 8) * HOURS.soc[hIdx], bs - 8, bs * 0.12); c.fill();
    c.fillStyle = C.onInkSoft; c.fillRect(bx + bs * 2, by + bs * 0.3, bs * 0.14, bs * 0.4);
    c.fillStyle = C.paper; c.font = `700 ${bs * 0.42}px ${SANS}`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(Math.round(HOURS.soc[hIdx] * 100) + "%", bx + bs, by + bs / 2 + 1); c.restore();
    footnote(c, "Illustrative day. Full assessments model 8,760 hours.", true, seg(lt, 1, 1.6));
  }

  // ---------- scene 6: devices ----------
  function screenImg(c, img, x, y, w, h, scrollP) {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    if (img) { const s = w / img.width, ih = img.height * s; c.drawImage(img, x, y - Math.max(0, ih - h) * scrollP, w, ih); }
    else { c.fillStyle = C.soft; c.fillRect(x, y, w, h); }
    c.restore();
  }
  function laptop(c, x, y, w, img, scrollP) {
    const h = w * 0.625, b = w * 0.022;
    c.save(); c.shadowColor = "rgba(19,36,31,.28)"; c.shadowBlur = w * 0.05; c.shadowOffsetY = w * 0.02;
    rr(c, x, y, w, h, w * 0.025); c.fillStyle = "#1c1f1e"; c.fill(); c.restore();
    screenImg(c, img, x + b, y + b, w - 2 * b, h - 2 * b, scrollP);
    c.beginPath(); c.moveTo(x - w * 0.07, y + h); c.lineTo(x + w * 1.07, y + h); c.lineTo(x + w * 1.03, y + h + w * 0.035); c.lineTo(x - w * 0.03, y + h + w * 0.035); c.closePath();
    c.fillStyle = "#c9cfcb"; c.fill(); c.fillStyle = "#aab2ad"; c.fillRect(x + w * 0.42, y + h, w * 0.16, w * 0.008);
    return h + w * 0.035;
  }
  function phone(c, x, y, w, img, scrollP) {
    const h = w * 2.06, b = w * 0.045;
    c.save(); c.shadowColor = "rgba(19,36,31,.35)"; c.shadowBlur = w * 0.12; c.shadowOffsetY = w * 0.05;
    rr(c, x, y, w, h, w * 0.16); c.fillStyle = "#111514"; c.fill(); c.restore();
    c.save(); rr(c, x + b, y + b, w - 2 * b, h - 2 * b, w * 0.12); c.clip();
    screenImg(c, img, x + b, y + b, w - 2 * b, h - 2 * b, scrollP); c.restore();
    rr(c, x + w * 0.38, y + b * 1.6, w * 0.24, w * 0.055, w * 0.03); c.fillStyle = "#111514"; c.fill();
    return h;
  }
  function sDevices(c, lt) {
    bg(c, C.soft); bug(c, false, 1);
    headline(c, { kicker: "Your workspace", head: "Plans your team|can *act on.*", sub: "Results, proposals in Word and PDF, and the parts list your installer needs." }, lt, false);
    const v = L.vis;
    const lp = easeOut(seg(lt, 0.2, 1.1)), pp = backOut(seg(lt, 0.6, 1.4), 1.3);
    const scroll = ease(seg(lt, 1.3, 4.3));
    let lw, lx, ly, pw, px, py;
    if (L.mode === "land") { lw = v.w * 0.86; lx = v.x; ly = v.y + v.h * 0.16; pw = v.w * 0.24; px = v.x + v.w - pw; py = v.y + v.h * 0.2; }
    else { lw = v.w * 0.9; lx = v.x; ly = v.y + v.h * 0.04; pw = Math.min(v.w * 0.34, v.h * 0.45); px = v.x + v.w - pw; py = v.y + v.h - pw * 2.06; }
    c.save(); c.globalAlpha = lp; c.translate(0, (1 - lp) * L.u * 6);
    laptop(c, lx, ly, lw, lt < 2.6 ? IMG.results : IMG.proposal, lt < 2.6 ? seg(lt, 1.0, 2.6) * 0.5 : seg(lt, 2.6, 4.4) * 0.6); c.restore();
    // crossfade flash between results and proposal
    const fl = 1 - Math.abs(seg(lt, 2.45, 2.75) * 2 - 1);
    if (fl > 0 && fl < 1) { c.save(); c.globalAlpha = fl * 0.6; c.fillStyle = C.paper; const b = lw * 0.022; c.fillRect(lx + b, ly + b, lw - 2 * b, lw * 0.625 - 2 * b); c.restore(); }
    c.save(); c.globalAlpha = clamp(pp * 1.4); c.translate(0, (1 - pp) * L.u * 14);
    phone(c, px, py, pw, IMG.phone, scroll * 0.42); c.restore();
  }

  // ---------- scene 7: supplier quotes on one basis ----------
  const QUOTES = [
    { n: "Supplier A", tot: 2.48, per: 18.6 },
    { n: "Supplier B", tot: 2.24, per: 14.9 },
    { n: "Supplier C", tot: 2.61, per: 21.3 },
  ];
  function sQuotes(c, lt) {
    bg(c, C.ink); bug(c, true, 1);
    headline(c, { kicker: "Supplier quotes", head: "Compare quotes|*on one basis.*", sub: "Every supplier prices the same requirements, so you buy the right system once." }, lt, true);
    const v = L.vis, gap = Math.max(10, L.u * 1.6);
    const rowH = Math.min((v.h - gap * 2) / 3, v.w * 0.24);
    const top = v.y + (v.h - (rowH * 3 + gap * 2)) / 2;
    const align = ease(seg(lt, 1.3, 2.0));
    const best = seg(lt, 2.2, 2.6);
    QUOTES.forEach((qq, i) => {
      const p = backOut(seg(lt, 0.25 + i * 0.18, 0.85 + i * 0.18), 1.5);
      const messy = { x: (hash(i + 4) - 0.5) * v.w * 0.12, r: (hash(i + 8) - 0.5) * 0.12 };
      const x = v.x + messy.x * (1 - align), y = top + i * (rowH + gap);
      const hi = i === 1 && best > 0;
      c.save(); c.globalAlpha = clamp(p * 1.4); c.translate(x + v.w / 2, y + rowH / 2 - (1 - p) * rowH); c.rotate(messy.r * (1 - align));
      const sc = hi ? 1 + 0.04 * backOut(best, 2) : 1; c.scale(sc, sc); c.translate(-v.w / 2, -rowH / 2);
      rr(c, 0, 0, v.w, rowH, rowH * 0.16); c.fillStyle = hi ? C.acid : C.panel; c.fill();
      const fs = rowH * 0.2, ink = hi ? C.ink : C.paper, mut = hi ? C.moss : C.onInkMuted;
      c.textBaseline = "middle"; c.font = `700 ${fs}px ${SANS}`; c.fillStyle = ink; c.fillText(qq.n, rowH * 0.3, rowH * 0.32);
      c.font = `500 ${fs * 0.8}px ${SANS}`; c.fillStyle = mut; c.fillText("KES " + qq.tot.toFixed(2) + "M total", rowH * 0.3, rowH * 0.68);
      // cost per kWh bar, appears once quotes are aligned
      const bp = easeOut(seg(lt, 1.6 + i * 0.1, 2.3 + i * 0.1));
      const bx = v.w * 0.46, bw = v.w * 0.32 * (qq.per / 22) * bp, bh = rowH * 0.16;
      c.fillStyle = hi ? C.ink : i === 1 ? C.acid : "rgba(255,255,255,.18)"; rr(c, bx, rowH / 2 - bh / 2, Math.max(bh, bw), bh, bh / 2); c.fill();
      c.globalAlpha *= bp; c.font = `700 ${fs * 0.95}px ${SERIF}`; c.fillStyle = ink; c.textAlign = "right";
      c.fillText(qq.per.toFixed(1), v.w - rowH * 0.3, rowH * 0.42); c.font = `500 ${fs * 0.62}px ${SANS}`; c.fillStyle = mut; c.fillText("KES per kWh", v.w - rowH * 0.3, rowH * 0.72);
      c.restore();
    });
    if (best > 0) {
      const bs = rowH * 0.42, bx = v.x + v.w - bs * 0.2, by = top + rowH + gap - bs * 0.3;
      c.save(); c.translate(bx, by); c.scale(backOut(best, 2.2), backOut(best, 2.2));
      c.fillStyle = C.ink; c.beginPath(); c.arc(0, 0, bs / 2, 0, Math.PI * 2); c.fill();
      c.strokeStyle = C.acid; c.lineWidth = bs * 0.12; c.lineCap = "round"; c.lineJoin = "round";
      c.beginPath(); c.moveTo(-bs * 0.2, 0); c.lineTo(-bs * 0.04, bs * 0.16); c.lineTo(bs * 0.22, -bs * 0.14); c.stroke(); c.restore();
    }
    footnote(c, "Illustrative quotes. Supplier quotes are part of Pro.", true, seg(lt, 1, 1.6));
  }

  // ---------- scene 8: end card ----------
  function sEnd(c, lt) {
    bg(c, C.paper);
    const land = L.mode === "land";
    const s = Math.min(W, H) * (land ? 0.17 : 0.2);
    const beat = Math.max(0, Math.sin(((lt - 0.2) / 0.6) * Math.PI * 2)) ** 8 * 0.05;
    const lx = W / 2, ly = H * (land ? 0.25 : 0.24);
    c.save(); c.globalAlpha = 0.6 * seg(lt, 0.1, 0.6); c.fillStyle = C.acid; c.beginPath(); c.arc(lx, ly, s * 0.62 * (1 + beat), 0, Math.PI * 2); c.fill(); c.restore();
    drawLogo(c, lx, ly, s * (1 + beat), C.moss, easeOut(seg(lt, 0.05, 0.8)));
    const box = { x: L.pad, y: ly + s * 0.75, w: W - 2 * L.pad, h: H * (land ? 0.32 : 0.3) };
    const by = headline(c, { head: "Start with|*this month's bill.*" }, lt - 0.3, false, box, { align: "center", vtop: true });
    // CTA button
    const ch = Math.max(44, Math.min(L.u * 8.4, H * 0.08)), cw = Math.min(W - 2 * L.pad, ch * 6.6);
    const cp = backOut(seg(lt, 1.2, 1.8), 1.8), cy = by + ch * 0.5;
    c.save(); c.translate(W / 2, cy + ch / 2); c.scale(cp, cp);
    c.shadowColor = "rgba(168,191,42,.45)"; c.shadowBlur = ch * 0.5; c.shadowOffsetY = ch * 0.12;
    rr(c, -cw / 2, -ch / 2, cw, ch, ch * 0.2); c.fillStyle = C.acid; c.fill(); c.shadowColor = "transparent";
    c.fillStyle = C.ink; c.font = `700 ${ch * 0.34}px ${SANS}`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("Try the free calculator  →", 0, 1);
    // shimmer across the button
    const sh = seg(lt, 2.0, 2.8);
    if (sh > 0 && sh < 1) { c.save(); rr(c, -cw / 2, -ch / 2, cw, ch, ch * 0.2); c.clip(); const gx = lerp(-cw, cw, sh); const g = c.createLinearGradient(gx - ch, 0, gx + ch, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(-cw / 2, -ch / 2, cw, ch); c.restore(); }
    c.restore();
    const up = easeOut(seg(lt, 1.6, 2.2));
    const fs = Math.max(13, ch * 0.36);
    c.save(); c.globalAlpha = up; c.textAlign = "center"; c.textBaseline = "top";
    c.font = `700 ${fs * 1.25}px ${SANS}`; c.fillStyle = C.moss; c.fillText("stimapulse.com", W / 2, cy + ch * 1.45 + (1 - up) * 10);
    c.font = `500 ${fs * 0.82}px ${SANS}`; c.fillStyle = C.muted;
    const trust = ["Free, no sign-up", "Reviewed KPLC tariffs", "Results in a minute"];
    const tl = trust.join("   ·   ");
    if (c.measureText(tl).width < W - 2 * L.pad) c.fillText(tl, W / 2, cy + ch * 1.45 + fs * 2.2);
    else trust.forEach((t, i) => c.fillText(t, W / 2, cy + ch * 1.45 + fs * (2.2 + i * 1.3)));
    c.restore();
  }

  // ---------- transitions + frame ----------
  function drawScene(c, i, t) {
    const sc = SCENES[i]; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.letterSpacing = "0px";
    sc.draw(c, clamp(t - sc.s, 0, sc.e - sc.s + 2), sc.e - sc.s); c.restore();
  }
  function composite(tin, p, t) {
    const A = buf[0], B = buf[1];
    ctx.save();
    if (tin.type === "flicker") {
      const f = Math.floor(t * FPS); const on = p > 0.85 || (p > 0.2 && hash(f) > 0.55);
      ctx.drawImage(on ? B : A, 0, 0);
      if (!on) { ctx.fillStyle = `rgba(255,255,255,${0.08 * hash(f + 3)})`; ctx.fillRect(0, 0, W, H); }
    } else if (tin.type === "iris") {
      ctx.drawImage(A, 0, 0); const r = Math.hypot(W, H) * 0.55 * easeIn(p) * 1.05;
      ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(B, 0, 0);
    } else if (tin.type === "push") {
      const k = ease(p);
      if (tin.dir === "up") { ctx.drawImage(A, 0, -k * H); ctx.drawImage(B, 0, H - k * H); }
      else { ctx.drawImage(A, -k * W, 0); ctx.drawImage(B, W - k * W, 0); }
    } else if (tin.type === "wipe") {
      const k = ease(p), sk = H * 0.35, x = lerp(-sk - W * 0.08, W + W * 0.08, k);
      ctx.drawImage(A, 0, 0);
      ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x + sk, 0); ctx.lineTo(x, H); ctx.lineTo(0, H); ctx.clip(); ctx.drawImage(B, 0, 0); ctx.restore();
      const band = W * 0.05; ctx.fillStyle = C.acid; ctx.beginPath(); ctx.moveTo(x + sk, 0); ctx.lineTo(x + sk + band, 0); ctx.lineTo(x + band, H); ctx.lineTo(x, H); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function renderAt(t) {
    t = clamp(t, 0, DUR - 1e-4); lastT = t;
    let i = SCENES.findIndex((s) => t >= s.s && t < s.e); if (i < 0) i = SCENES.length - 1;
    const sc = SCENES[i];
    if (i > 0 && sc.tin && t < sc.s + sc.tin.d) {
      drawScene(bctx[0], i - 1, t); drawScene(bctx[1], i, t);
      composite(sc.tin, (t - sc.s) / sc.tin.d, t);
    } else drawScene(ctx, i, t);
    // fade from black at the head, gentle grain everywhere
    if (t < 0.35) { ctx.fillStyle = `rgba(13,26,22,${1 - t / 0.35})`; ctx.fillRect(0, 0, W, H); }
    grain(ctx, t, 0.05);
    // thin progress pulse line along the bottom
    ctx.fillStyle = C.acid; ctx.globalAlpha = 0.85; ctx.fillRect(0, H - Math.max(2, L.u * 0.35), W * (t / DUR), Math.max(2, L.u * 0.35)); ctx.globalAlpha = 1;
  }

  // ---------- boot ----------
  const base = new URL(".", document.currentScript.src).href;
  async function boot() {
    if (RENDER) { document.body.classList.add("render"); resize(+q.get("w") || 1920, +q.get("h") || 1080); }
    else {
      if (q.has("embed")) document.body.classList.add("embed");
      const fitWindow = () => { const d = Math.min(2, window.devicePixelRatio || 1); resize(innerWidth * d, innerHeight * d); if (LOGO_PATH) renderAt(lastT); };
      fitWindow(); addEventListener("resize", fitWindow);
    }
    await Promise.all([document.fonts.load(`700 40px Gelasio`), document.fonts.load(`italic 700 40px Gelasio`), document.fonts.load(`700 40px Inter`), document.fonts.load(`500 40px Inter`),
      loadImage("results", base + "shots/results.jpg"), loadImage("proposal", base + "shots/proposal.jpg"), loadImage("phone", base + "shots/phone.jpg")]);
    await document.fonts.ready;
    prepare();
    window.FILM = { duration: DUR, fps: FPS, scenes: SCENES.map(({ id, s, e }) => ({ id, s, e })) };
    window.renderAt = (t) => { renderAt(t); };
    window.resizeFilm = (w, h) => { resize(w, h); };
    window.__ready = true;
    if (RENDER) return;
    if (q.has("t")) { renderAt(+q.get("t")); return; }
    live();
  }
  function live() {
    const audio = new Audio(base + "../out/soundtrack.mp3"); audio.preload = "auto";
    let start = performance.now(), paused = false, pausedAt = 0, soundOn = false;
    const btnPlay = document.getElementById("play"), btnSound = document.getElementById("sound");
    audio.addEventListener("error", () => { btnSound.hidden = true; });
    const now = () => ((paused ? pausedAt : performance.now()) - start) / 1000 % (DUR + 1.2);
    const syncAudio = () => { if (!soundOn) return; const t = now(); if (t < DUR) { if (Math.abs(audio.currentTime - t) > 0.15) audio.currentTime = t; if (audio.paused && !paused) audio.play().catch(() => {}); } };
    btnPlay.onclick = () => { if (paused) { start += performance.now() - pausedAt; paused = false; btnPlay.textContent = "Pause"; document.body.classList.remove("paused"); syncAudio(); } else { pausedAt = performance.now(); paused = true; btnPlay.textContent = "Play"; document.body.classList.add("paused"); audio.pause(); } };
    btnSound.onclick = () => { soundOn = !soundOn; btnSound.textContent = soundOn ? "Sound off" : "Sound on"; if (soundOn) syncAudio(); else audio.pause(); };
    document.getElementById("restart").onclick = () => { start = performance.now(); pausedAt = start; audio.currentTime = 0; syncAudio(); };
    addEventListener("keydown", (e) => { if (e.code === "Space") { e.preventDefault(); btnPlay.click(); } });
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { renderAt(DUR - 0.5); return; }
    const loop = () => { const t = now(); renderAt(Math.min(t, DUR - 0.01)); if (soundOn && t >= DUR && !audio.paused) audio.pause(); if (soundOn && t < 0.1) syncAudio(); requestAnimationFrame(loop); };
    loop();
  }
  boot();
})();
