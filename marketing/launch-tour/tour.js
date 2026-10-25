/* StimaPulse Launch Tour & Feature Deep-Dive Video Engine
 *
 * Programmatic Motion Graphics, Feature Explanations, Manim-style Vector Flows,
 * WhisperX Karaoke Subtitles, and Executive Value Proposition.
 *
 * Implements window.renderAt(t) for exact frame capture with Playwright / FFmpeg,
 * and live interactive playback with scrubber, speed, format, audio synth, and snapshot.
 */
(() => {
  "use strict";

  // --- Palette & Design Tokens (mirrors globals.css) ---
  const C = {
    ink: "#13241f", ink2: "#0d1a16", inkDark: "#080e0c",
    panel: "#1b302a", panelBorder: "#2a473e",
    paper: "#f5f4ed", surface: "#ffffff",
    soft: "#eef2ed", line: "#dce3de",
    muted: "#7d8f86", onInkSoft: "#b0beb8", onInkMuted: "#9fb0aa",
    acid: "#d9f95f", acidDeep: "#a8bf2a", acidGlow: "rgba(217, 249, 95, 0.4)",
    moss: "#275d4a", mossLight: "#3f8a6e",
    solar: "#eda100", battery: "#1baf7a", grid: "#2a78d6",
    generator: "#eb6834", danger: "#e34948", water: "#1bb3d8",
  };
  const SERIF = "Gelasio, Georgia, serif";
  const SANS = "Inter, system-ui, -apple-system, sans-serif";
  const LOGO = "M74 18H43C15 18 14 53 35 53L44 42L69 61C89 77 73 82 60 82H24";
  const FPS = 30;

  // --- Chapter Timeline Definitions ---
  const CHAPTERS = [
    { id: "crisis", label: "1. The Power Crisis", s: 0.0, e: 7.5, draw: drawCrisis, bg: C.inkDark },
    { id: "reveal", label: "2. StimaPulse Mission", s: 7.5, e: 14.5, draw: drawReveal, bg: C.ink2 },
    { id: "calculator", label: "3. Instant Sizing", s: 14.5, e: 23.5, draw: drawCalculator, bg: C.paper },
    { id: "simulation", label: "4. 8,760h Manim Flow", s: 23.5, e: 35.5, draw: drawSimulation, bg: C.ink2 },
    { id: "water", label: "5. Solar Water Engine", s: 35.5, e: 46.5, draw: drawWater, bg: C.ink },
    { id: "customers", label: "6. Customer Portfolio", s: 46.5, e: 57.0, draw: drawCustomers, bg: C.paper },
    { id: "proposal", label: "7. Bankable Proposal & BOM", s: 57.0, e: 67.5, draw: drawProposal, bg: C.soft },
    { id: "quotes", label: "8. Supplier RFP Normalizer", s: 67.5, e: 77.0, draw: drawQuotes, bg: C.ink2 },
    { id: "copilot", label: "9. AI Tariff Copilot", s: 77.0, e: 85.5, draw: drawCopilot, bg: C.ink },
    { id: "value", label: "10. ROI Value Proposition", s: 85.5, e: 95.0, draw: drawValue, bg: C.inkDark },
    { id: "launch", label: "11. Commercial Launch", s: 95.0, e: 102.0, draw: drawLaunch, bg: C.paper },
  ];
  const DURATION = CHAPTERS[CHAPTERS.length - 1].e;

  // --- WhisperX Subtitle Transcript with Word Timings ---
  const SUBTITLES = [
    { s: 0.2, e: 3.5, text: "In Kenya, commercial power tariffs keep climbing past 34 shillings per kilowatt-hour." },
    { s: 3.8, e: 7.2, text: "And during grid blackouts, backup diesel generators burn up to 55 shillings a unit." },
    { s: 7.6, e: 11.2, text: "Introducing StimaPulse: institutional energy decisions, made simple." },
    { s: 11.5, e: 14.2, text: "Transforming electricity bills into bankable solar and storage investments." },
    { s: 14.6, e: 18.8, text: "First, the instant calculator: enter one monthly bill, get four clear engineering answers." },
    { s: 19.0, e: 23.2, text: "Exact solar sizing, battery capacity, monthly savings, and a 3.7-year payback." },
    { s: 23.6, e: 29.5, text: "Next, the full assessment engine models every one of the 8,760 hours in a year." },
    { s: 29.8, e: 35.2, text: "Live power vectors route solar to loads, store surplus in batteries, and eliminate peak grid tariffs." },
    { s: 35.6, e: 41.0, text: "For agriculture and commercial sites, our solar water pumping engine sizes borehole hydraulics." },
    { s: 41.2, e: 46.2, text: "Dynamic drawdown, total dynamic head, and tank storage replace diesel pumps forever." },
    { s: 46.6, e: 51.5, text: "For solar EPCs and multi-site owners, manage your customer accounts and pipeline in one dashboard." },
    { s: 51.8, e: 56.6, text: "Track facilities, assessment drafts, site survey logs, and client approval stages." },
    { s: 57.1, e: 62.0, text: "Generate bankable, board-ready proposals in Word and PDF with a single click." },
    { s: 62.2, e: 67.2, text: "Complete with bills of materials, Tier-1 equipment specs, and EPRA regulatory standards." },
    { s: 67.6, e: 72.2, text: "When buying equipment, normalize supplier bids onto one standardized baseline." },
    { s: 72.5, e: 76.6, text: "Compare levelized cost per kilowatt-hour so you buy the right system once." },
    { s: 77.1, e: 81.2, text: "Our AI Copilot audits utility bills, flagging power factor penalties and tariff misclassifications." },
    { s: 81.5, e: 85.2, text: "Uncovering instant operational savings before you even install a single panel." },
    { s: 85.6, e: 90.0, text: "Why it matters: cut electricity OPEX by 80%, erase diesel waste, and protect EBITDA." },
    { s: 90.2, e: 94.6, text: "Unlocking over 14 million shillings in cumulative net gain over 25 years." },
    { s: 95.1, e: 101.5, text: "Start with this month's bill. Explore the free calculator today at stimapulse.com." }
  ];

  // Pre-tokenize subtitles into words for karaoke highlighting
  const TOKENIZED_SUBS = SUBTITLES.map((sub) => {
    const words = sub.text.split(" ");
    const span = (sub.e - sub.s) / Math.max(1, words.length);
    const tokenWords = words.map((w, i) => ({
      w,
      s: sub.s + i * span,
      e: sub.s + (i + 1) * span
    }));
    return { ...sub, tokenWords };
  });

  // --- Mathematical Utilities ---
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  const easeIn = (p) => p * p * p;
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const backOut = (p, s = 1.6) => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);
  const expoOut = (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  // --- Canvas & Layout Setup ---
  const canvas = document.getElementById("tour-canvas");
  const ctx = canvas.getContext("2d");
  let W = 1920, H = 1080;
  let layoutMode = "land"; // land (16:9), port (9:16), square (1:1), feed (4:5)
  let u = 19.2; // scale unit
  let pad = 120;
  let LOGO_PATH = new Path2D(LOGO);

  function updateLayout(w, h) {
    W = Math.round(w);
    H = Math.round(h);
    canvas.width = W;
    canvas.height = H;
    const ar = W / H;
    if (ar > 1.3) layoutMode = "land";
    else if (ar < 0.75) layoutMode = "port";
    else if (ar <= 0.9) layoutMode = "feed";
    else layoutMode = "square";

    u = Math.min(W, H) / 100;
    pad = layoutMode === "port" ? W * 0.07 : Math.min(W, H) * 0.08;
  }

  // --- Base Graphics Helpers ---
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  }

  function drawLogoMark(c, x, y, size, color, strokeWidth = 14) {
    c.save();
    c.translate(x - size / 2, y - size / 2);
    c.scale(size / 100, size / 100);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = strokeWidth;
    c.strokeStyle = color;
    c.stroke(LOGO_PATH);
    c.restore();
  }

  function drawHeader(c, kicker, title, accentWord, dark, lt) {
    const isLand = layoutMode === "land";
    const x = isLand ? pad : W / 2;
    const y = isLand ? pad * 1.1 : pad * 0.9;
    const align = isLand ? "left" : "center";

    // Kicker
    const kp = easeOut(seg(lt, 0.05, 0.5));
    const ks = Math.max(12, u * 1.8);
    c.save();
    c.globalAlpha = kp;
    c.font = `700 ${ks}px ${SANS}`;
    c.letterSpacing = `${ks * 0.15}px`;
    c.textAlign = align;
    c.textBaseline = "top";
    c.fillStyle = dark ? C.acid : C.moss;
    c.fillText(kicker.toUpperCase(), x, y);
    c.restore();

    // Main Title
    const tp = expoOut(seg(lt, 0.2, 0.85));
    const ts = isLand ? u * 4.8 : layoutMode === "port" ? u * 5.6 : u * 4.4;
    c.save();
    c.globalAlpha = tp;
    c.font = `700 ${ts}px ${SERIF}`;
    c.letterSpacing = "-0.02em";
    c.textAlign = align;
    c.textBaseline = "top";
    c.fillStyle = dark ? C.paper : C.ink;

    const fullY = y + ks * 1.8 + (1 - tp) * 12;
    if (accentWord && title.includes(accentWord)) {
      const parts = title.split(accentWord);
      if (align === "left") {
        c.fillText(parts[0], x, fullY);
        const w1 = c.measureText(parts[0]).width;
        c.fillStyle = dark ? C.acid : C.moss;
        c.font = `italic 700 ${ts}px ${SERIF}`;
        c.fillText(accentWord, x + w1, fullY);
        const w2 = c.measureText(accentWord).width;
        c.font = `700 ${ts}px ${SERIF}`;
        c.fillStyle = dark ? C.paper : C.ink;
        c.fillText(parts[1] || "", x + w1 + w2, fullY);
      } else {
        c.fillText(title, x, fullY);
      }
    } else {
      c.fillText(title, x, fullY);
    }
    c.restore();
    return fullY + ts * 1.35;
  }

  function drawCard(c, x, y, w, h, bgCol, borderCol, r = 16) {
    c.save();
    rr(c, x, y, w, h, r);
    c.fillStyle = bgCol;
    c.fill();
    if (borderCol) {
      c.strokeStyle = borderCol;
      c.lineWidth = 1.5;
      c.stroke();
    }
    c.restore();
  }

  // --- Chapter 1: The Commercial Energy Crisis ---
  function drawCrisis(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "The Commercial Reality", "Kenyan power tariffs keep climbing.", "climbing", true, lt);

    const vX = isLand ? pad : pad;
    const vY = headerBottom + u * 2;
    const vW = W - pad * 2;
    const vH = H - vY - pad * 0.8;

    // Split into 2 dramatic visual cards:
    // 1. Surging KPLC Commercial Tariff
    // 2. Blackouts & Cash-burning Diesel Generator
    const cardW = isLand ? (vW - u * 3) / 2 : vW;
    const cardH = isLand ? vH : (vH - u * 2) / 2;

    // Card 1: Grid Tariff Escalation
    const p1 = backOut(seg(lt, 0.4, 1.2), 1.2);
    const c1X = vX;
    const c1Y = vY;
    c.save();
    c.globalAlpha = clamp(p1 * 1.5);
    drawCard(c, c1X, c1Y, cardW, cardH, C.panel, C.panelBorder, u * 2);

    // Badge
    c.font = `700 ${u * 1.5}px ${SANS}`;
    c.fillStyle = C.grid;
    c.fillText("KPLC COMMERCIAL TARIFF (SC / CI1)", c1X + u * 3, c1Y + u * 3.5);

    // Big animated number
    const tariffVal = lerp(22.4, 34.8, ease(seg(lt, 0.8, 3.8)));
    c.font = `700 ${u * 6.5}px ${SERIF}`;
    c.fillStyle = C.paper;
    c.fillText(`KES ${tariffVal.toFixed(1)}`, c1X + u * 3, c1Y + u * 11);
    c.font = `600 ${u * 2}px ${SANS}`;
    c.fillStyle = C.onInkMuted;
    c.fillText("/ kWh delivered + fuel charge + EPRA levy", c1X + u * 3, c1Y + u * 14);

    // Ascending graph line
    const graphY = c1Y + cardH - u * 3;
    const graphH = cardH * 0.35;
    const graphW = cardW - u * 6;
    const gx = c1X + u * 3;

    c.strokeStyle = C.danger;
    c.lineWidth = 3.5;
    c.shadowColor = C.danger;
    c.shadowBlur = 12;
    c.beginPath();
    const pts = 24;
    const lineProg = ease(seg(lt, 0.8, 3.5));
    for (let i = 0; i <= pts * lineProg; i++) {
      const px = gx + (i / pts) * graphW;
      const py = graphY - Math.pow(i / pts, 1.5) * graphH;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
    c.shadowBlur = 0;
    c.restore();

    // Card 2: Diesel Generator Outages
    const p2 = backOut(seg(lt, 1.8, 2.6), 1.2);
    const c2X = isLand ? vX + cardW + u * 3 : vX;
    const c2Y = isLand ? vY : vY + cardH + u * 2;

    c.save();
    c.globalAlpha = clamp(p2 * 1.5);
    drawCard(c, c2X, c2Y, cardW, cardH, C.panel, C.panelBorder, u * 2);

    c.font = `700 ${u * 1.5}px ${SANS}`;
    c.fillStyle = C.generator;
    c.fillText("UNANNOUNCED BLACKOUTS & DIESEL", c2X + u * 3, c2Y + u * 3.5);

    const dieselCost = lerp(0, 54.8, ease(seg(lt, 2.5, 5.0)));
    c.font = `700 ${u * 6.5}px ${SERIF}`;
    c.fillStyle = C.generator;
    c.fillText(`KES ${dieselCost.toFixed(1)}`, c2X + u * 3, c2Y + u * 11);
    c.font = `600 ${u * 2}px ${SANS}`;
    c.fillStyle = C.onInkMuted;
    c.fillText("/ kWh equivalent diesel generator burn", c2X + u * 3, c2Y + u * 14);

    // Warning alert box inside
    const alertY = c2Y + u * 17;
    const alertW = cardW - u * 6;
    drawCard(c, c2X + u * 3, alertY, alertW, cardH - u * 20, "rgba(235, 104, 52, 0.12)", "rgba(235, 104, 52, 0.35)", u);
    c.font = `600 ${u * 1.8}px ${SANS}`;
    c.fillStyle = C.paper;
    c.fillText("⚠️ Up to 35% of commercial operating margins", c2X + u * 5, alertY + u * 3.5);
    c.font = `400 ${u * 1.6}px ${SANS}`;
    c.fillStyle = C.onInkSoft;
    c.fillText("are eroded by diesel fuel and unplanned downtime.", c2X + u * 5, alertY + u * 6.5);

    c.restore();
  }

  // --- Chapter 2: StimaPulse Mission & Reveal ---
  function drawReveal(c, lt) {
    const isLand = layoutMode === "land";
    const cx = W / 2, cy = H * 0.42;
    const logoS = Math.min(W, H) * (isLand ? 0.24 : 0.28);

    // Glowing heartbeat wave that converges into logo
    const beat = 1 + Math.sin(lt * 6) * 0.04;
    const haloAlpha = seg(lt, 0.2, 1.0) * 0.55;
    c.save();
    c.fillStyle = C.acid;
    c.globalAlpha = haloAlpha;
    c.beginPath();
    c.arc(cx, cy, (logoS * 0.65) * beat, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // Canonical S Pulse mark
    drawLogoMark(c, cx, cy, logoS * beat, C.acid, 15);

    // Wordmark
    const wp = expoOut(seg(lt, 1.0, 1.8));
    c.save();
    c.globalAlpha = wp;
    c.font = `700 ${u * 5.2}px ${SANS}`;
    c.letterSpacing = "-0.03em";
    c.fillStyle = C.paper;
    c.textAlign = "center";
    c.fillText("StimaPulse", cx, cy + logoS * 0.75 + (1 - wp) * 15);

    // Tagline & Mission
    c.font = `italic 700 ${u * 3.8}px ${SERIF}`;
    c.fillStyle = C.acid;
    c.fillText("Energy decisions, made simple.", cx, cy + logoS * 1.05 + (1 - wp) * 15);

    c.font = `400 ${u * 2.1}px ${SANS}`;
    c.fillStyle = C.onInkSoft;
    c.fillText("Commercial solar, battery backup and agrivoltaics for Kenyan enterprises.", cx, cy + logoS * 1.35);

    // Trust Pillars
    const pills = ["Reviewed KPLC Tariffs", "8,760h Engineering Model", "EPRA Compliant Proposals", "Bankable Cash Flows"];
    const pW = u * 20, pGap = u * 2;
    const totalW = pills.length * pW + (pills.length - 1) * pGap;
    let startX = cx - totalW / 2;
    const pillY = cy + logoS * 1.62;

    if (isLand) {
      pills.forEach((text, i) => {
        const pp = expoOut(seg(lt, 2.0 + i * 0.15, 2.8 + i * 0.15));
        c.save();
        c.globalAlpha = pp;
        drawCard(c, startX + i * (pW + pGap), pillY, pW, u * 4.2, "rgba(255,255,255,0.06)", "rgba(255,255,255,0.15)", u);
        c.font = `600 ${u * 1.4}px ${SANS}`;
        c.fillStyle = C.paper;
        c.textAlign = "center";
        c.fillText(text, startX + i * (pW + pGap) + pW / 2, pillY + u * 2.6);
        c.restore();
      });
    }
    c.restore();
  }

  // --- Chapter 3: Feature 1 - Instant Sizing Calculator ---
  function drawCalculator(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "Feature 01 · Instant Calculator", "One bill in. Four answers out.", "Four answers", false, lt);

    const vX = isLand ? pad : pad * 0.8;
    const vY = headerBottom + u * 1.5;
    const vW = W - vX * 2;
    const vH = H - vY - pad * 0.7;

    // Monthly Bill Input Pill
    const pillW = Math.min(vW * 0.6, u * 36);
    const pillH = u * 5.2;
    const pillX = isLand ? vX : (W - pillW) / 2;
    const pillY = vY;

    const ip = backOut(seg(lt, 0.2, 0.8), 1.3);
    c.save();
    c.globalAlpha = clamp(ip * 1.5);
    drawCard(c, pillX, pillY, pillW, pillH, C.ink, null, pillH / 2);
    c.font = `600 ${u * 1.8}px ${SANS}`;
    c.fillStyle = C.paper;
    c.textAlign = "center";
    c.fillText("Monthly KPLC Bill: KES 60,000", pillX + pillW / 2, pillY + pillH * 0.62);
    c.restore();

    // 4 Key Output Cards Grid
    const cards = [
      { k: "SOLAR ARRAY", v: "16.74 kWp", d: "27 × 620 W Tier-1 bifacial panels", col: C.solar },
      { k: "HYBRID INVERTER", v: "15.0 kW", d: "Three-phase hybrid with smart BMS", col: C.grid },
      { k: "USABLE BATTERY", v: "6.0 kWh", d: "LiFePO4 backup, 6000 cycles at 90% DoD", col: C.battery },
      { k: "MONTHLY SAVINGS", v: "KES 49,932", d: "Estimated monthly power bill reduction", col: C.moss, hi: true }
    ];

    const gap = u * 2;
    const gridY = pillY + pillH + u * 2;
    const gridH = vH - (pillH + u * 2);
    const cols = isLand ? 4 : 2;
    const rows = isLand ? 1 : 2;
    const cW = (vW - gap * (cols - 1)) / cols;
    const cH = isLand ? gridH * 0.75 : (gridH - gap) / 2;

    cards.forEach((item, i) => {
      const colIdx = i % cols;
      const rowIdx = Math.floor(i / cols);
      const cx = vX + colIdx * (cW + gap);
      const cy = gridY + rowIdx * (cH + gap);

      const cp = backOut(seg(lt, 0.8 + i * 0.2, 1.6 + i * 0.2), 1.4);
      c.save();
      c.globalAlpha = clamp(cp * 1.4);
      c.translate(cx + cW / 2, cy + cH / 2);
      c.scale(0.85 + 0.15 * cp, 0.85 + 0.15 * cp);
      c.translate(-cW / 2, -cH / 2);

      drawCard(c, 0, 0, cW, cH, item.hi ? C.ink : C.surface, item.hi ? C.acid : C.line, u * 1.6);

      // Top color indicator bar
      rr(c, 0, 0, cW, u * 0.8, u * 0.4);
      c.fillStyle = item.col;
      c.fill();

      // Card Header
      c.font = `700 ${u * 1.4}px ${SANS}`;
      c.letterSpacing = `${u * 0.1}px`;
      c.fillStyle = item.hi ? C.acid : C.muted;
      c.textAlign = "left";
      c.fillText(item.k, u * 2.5, u * 4.2);

      // Value
      c.font = `700 ${u * 4.2}px ${SERIF}`;
      c.letterSpacing = "-0.02em";
      c.fillStyle = item.hi ? C.paper : C.ink;
      c.fillText(item.v, u * 2.5, cH * 0.52);

      // Description
      c.font = `500 ${u * 1.5}px ${SANS}`;
      c.fillStyle = item.hi ? C.onInkSoft : C.muted;
      c.fillText(item.d, u * 2.5, cH - u * 3.5);

      c.restore();
    });

    // Payback badge
    if (isLand) {
      const pp = backOut(seg(lt, 2.4, 3.2), 1.8);
      c.save();
      c.globalAlpha = pp;
      const badgeW = u * 34, badgeH = u * 4.6;
      const bx = vX + vW - badgeW, by = vY;
      drawCard(c, bx, by, badgeW, badgeH, C.acid, null, badgeH / 2);
      c.font = `700 ${u * 1.8}px ${SANS}`;
      c.fillStyle = C.ink;
      c.textAlign = "center";
      c.fillText("⚡ Pays back in about 3.7 years", bx + badgeW / 2, by + badgeH * 0.62);
      c.restore();
    }
  }

  // --- Chapter 4: Feature 2 - 8,760h Manim Flow Simulation ---
  function drawSimulation(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "Feature 02 · 8,760-Hour Engine", "Simulated hour by hour. All year.", "hour by hour", true, lt);

    const vX = isLand ? pad : pad * 0.8;
    const vY = headerBottom + u * 1.5;
    const vW = W - vX * 2;
    const vH = H - vY - pad * 0.7;

    // Left or Top: Manim Vector Power Distribution Graph with moving electron particles!
    const diagW = isLand ? vW * 0.45 : vW;
    const diagH = isLand ? vH : vH * 0.45;
    const chartW = isLand ? vW * 0.52 : vW;
    const chartH = isLand ? vH : vH * 0.52;
    const chartX = isLand ? vX + diagW + u * 2.5 : vX;
    const chartY = isLand ? vY : vY + diagH + u * 2;

    // Draw Vector Flow Diagram Card
    drawCard(c, vX, vY, diagW, diagH, C.panel, C.panelBorder, u * 1.8);
    c.font = `700 ${u * 1.6}px ${SANS}`;
    c.fillStyle = C.acid;
    c.fillText("REAL-TIME POWER VECTOR FLOW", vX + u * 2.5, vY + u * 3.5);

    // Nodes: Solar, Hybrid Inverter, Battery, Facility Load
    const invX = vX + diagW * 0.5, invY = vY + diagH * 0.5;
    const solX = vX + diagW * 0.2, solY = vY + diagH * 0.28;
    const batX = vX + diagW * 0.2, batY = vY + diagH * 0.75;
    const loadX = vX + diagW * 0.8, loadY = vY + diagH * 0.5;

    // Draw Busbar Lines
    const drawBus = (x1, y1, x2, y2, color) => {
      c.save();
      c.strokeStyle = color;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();

      // Flowing electron particles
      const count = 5;
      for (let i = 0; i < count; i++) {
        const offset = ((lt * 1.8 + i / count) % 1);
        const px = lerp(x1, x2, offset);
        const py = lerp(y1, y2, offset);
        c.fillStyle = C.acid;
        c.shadowColor = C.acid;
        c.shadowBlur = 8;
        c.beginPath();
        c.arc(px, py, u * 0.5, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    drawBus(solX, solY, invX, invY, C.solar);
    drawBus(batX, batY, invX, invY, C.battery);
    drawBus(invX, invY, loadX, loadY, C.paper);

    // Node Draw Helper
    const drawNode = (x, y, label, sub, color, r = u * 3.6) => {
      c.save();
      rr(c, x - r, y - r, r * 2, r * 2, r * 0.35);
      c.fillStyle = C.ink2;
      c.fill();
      c.strokeStyle = color;
      c.lineWidth = 2.5;
      c.stroke();
      c.font = `700 ${u * 1.3}px ${SANS}`;
      c.fillStyle = color;
      c.textAlign = "center";
      c.fillText(label, x, y - u * 0.5);
      c.font = `600 ${u * 1.1}px ${SANS}`;
      c.fillStyle = C.paper;
      c.fillText(sub, x, y + u * 1.2);
      c.restore();
    };

    drawNode(solX, solY, "SOLAR PV", "16.74 kWp", C.solar);
    drawNode(batX, batY, "BATTERY", "6.0 kWh", C.battery);
    drawNode(invX, invY, "INVERTER", "15 kW Hybrid", C.acid);
    drawNode(loadX, loadY, "FACILITY", "Demand 12 kW", C.paper);

    // Right: Diurnal 24h Area Chart & 8,760h Year Matrix
    drawCard(c, chartX, chartY, chartW, chartH, C.panel, C.panelBorder, u * 1.8);
    c.font = `700 ${u * 1.6}px ${SANS}`;
    c.fillStyle = C.paper;
    c.fillText("DIURNAL LOAD PROFILE & BATTERY DISPATCH", chartX + u * 2.5, chartY + u * 3.5);

    // Graph bounds
    const gx = chartX + u * 3, gy = chartY + u * 7;
    const gw = chartW - u * 6, gh = chartH - u * 12;

    // Draw Solar bell curve + Load line
    const sweep = ease(seg(lt, 0.4, 4.5));
    c.save();
    c.beginPath();
    c.rect(gx, gy - u * 2, gw * sweep, gh + u * 4);
    c.clip();

    // Solar Area
    c.beginPath();
    c.moveTo(gx, gy + gh);
    for (let h = 0; h <= 24; h++) {
      const px = gx + (h / 24) * gw;
      const solKw = h >= 6 && h <= 18 ? Math.sin(((h - 6) / 12) * Math.PI) * gh * 0.85 : 0;
      c.lineTo(px, gy + gh - solKw);
    }
    c.lineTo(gx + gw, gy + gh);
    c.closePath();
    c.fillStyle = "rgba(237, 161, 0, 0.4)";
    c.fill();
    c.strokeStyle = C.solar;
    c.lineWidth = 2.5;
    c.stroke();

    // Battery Peak Shaving Area (18:00 - 21:00)
    c.beginPath();
    c.moveTo(gx + (18 / 24) * gw, gy + gh);
    c.lineTo(gx + (18 / 24) * gw, gy + gh * 0.45);
    c.lineTo(gx + (22 / 24) * gw, gy + gh * 0.45);
    c.lineTo(gx + (22 / 24) * gw, gy + gh);
    c.closePath();
    c.fillStyle = "rgba(27, 175, 122, 0.5)";
    c.fill();

    // Demand dotted line
    c.strokeStyle = C.paper;
    c.lineWidth = 2;
    c.setLineDash([6, 6]);
    c.beginPath();
    for (let h = 0; h <= 24; h++) {
      const px = gx + (h / 24) * gw;
      const loadKw = (h >= 8 && h <= 17 ? 0.65 : 0.3) * gh;
      if (h === 0) c.moveTo(px, gy + gh - loadKw);
      else c.lineTo(px, gy + gh - loadKw);
    }
    c.stroke();
    c.restore();

    // Legend
    c.font = `600 ${u * 1.3}px ${SANS}`;
    c.fillStyle = C.solar;
    c.fillText("■ Solar Generation", gx, chartY + chartH - u * 2);
    c.fillStyle = C.battery;
    c.fillText("■ Battery Peak Shave", gx + u * 15, chartY + chartH - u * 2);
    c.fillStyle = C.paper;
    c.fillText("--- Commercial Demand", gx + u * 32, chartY + chartH - u * 2);
  }

  // --- Chapter 5: Feature 3 - Solar Water Pumping Engine ---
  function drawWater(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "Feature 03 · Solar Water & Agrivoltaics", "Sizing boreholes, pumps and hydraulics.", "boreholes, pumps", true, lt);

    const vX = isLand ? pad : pad * 0.8;
    const vY = headerBottom + u * 1.5;
    const vW = W - vX * 2;
    const vH = H - vY - pad * 0.7;

    // Left: Borehole Section Diagram
    const leftW = isLand ? vW * 0.52 : vW;
    const leftH = isLand ? vH : vH * 0.55;
    const rightW = isLand ? vW * 0.45 : vW;
    const rightX = isLand ? vX + leftW + u * 2.5 : vX;
    const rightY = isLand ? vY : vY + leftH + u * 2;

    drawCard(c, vX, vY, leftW, leftH, C.panel, C.panelBorder, u * 1.8);
    c.font = `700 ${u * 1.6}px ${SANS}`;
    c.fillStyle = C.water;
    c.fillText("BOREHOLE HYDRAULIC PROFILE", vX + u * 2.5, vY + u * 3.5);

    // Underground cross section
    const groundY = vY + leftH * 0.35;
    const wellX = vX + leftW * 0.35;
    const wellW = u * 8;
    const wellBottom = vY + leftH - u * 3;

    // Ground line
    c.strokeStyle = "#4a6358";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(vX + u * 2, groundY);
    c.lineTo(vX + leftW - u * 2, groundY);
    c.stroke();
    c.font = `600 ${u * 1.2}px ${SANS}`;
    c.fillStyle = C.muted;
    c.fillText("GROUND LEVEL (0.0 m)", vX + u * 3, groundY - u);

    // Well casing
    c.fillStyle = "#12201b";
    c.fillRect(wellX, groundY, wellW, wellBottom - groundY);
    c.strokeStyle = C.line;
    c.strokeRect(wellX, groundY, wellW, wellBottom - groundY);

    // Dynamic water level
    const waterY = groundY + (wellBottom - groundY) * 0.45;
    c.fillStyle = "rgba(27, 179, 216, 0.4)";
    c.fillRect(wellX, waterY, wellW, wellBottom - waterY);

    // Submersible pump
    const pumpY = wellBottom - u * 6;
    drawCard(c, wellX + u, pumpY, wellW - u * 2, u * 5, C.water, C.acid, 4);
    c.font = `700 ${u * 1.1}px ${SANS}`;
    c.fillStyle = C.ink;
    c.textAlign = "center";
    c.fillText("SOLAR PUMP", wellX + wellW / 2, pumpY + u * 2.8);

    // Pipe rising to surface and into storage tank
    c.strokeStyle = C.water;
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(wellX + wellW / 2, pumpY);
    c.lineTo(wellX + wellW / 2, groundY - u * 4);
    c.lineTo(vX + leftW * 0.8, groundY - u * 4);
    c.lineTo(vX + leftW * 0.8, groundY - u * 8);
    c.stroke();

    // Storage tank
    const tankX = vX + leftW * 0.72;
    const tankY = groundY - u * 14;
    drawCard(c, tankX, tankY, u * 12, u * 10, C.ink2, C.water, u);
    c.fillStyle = C.water;
    c.font = `700 ${u * 1.3}px ${SANS}`;
    c.fillText("STORAGE TANK", tankX + u * 6, tankY + u * 4.5);
    c.font = `600 ${u * 1.1}px ${SANS}`;
    c.fillStyle = C.paper;
    c.fillText("50 m³ Capacity", tankX + u * 6, tankY + u * 7);

    // Metrics Card (Right)
    drawCard(c, rightX, rightY, rightW, leftH, C.panel, C.panelBorder, u * 1.8);
    c.font = `700 ${u * 1.6}px ${SANS}`;
    c.fillStyle = C.paper;
    c.fillText("HYDRAULIC SIZING SPECIFICATION", rightX + u * 2.5, rightY + u * 3.5);

    const metrics = [
      { l: "Drilled Depth", v: "140 m", s: "Geological survey verified" },
      { l: "Static Water Level", v: "35.0 m", s: "Baseline resting aquifer head" },
      { l: "Dynamic Pumping Level", v: "65.0 m", s: "Drawdown at maximum test yield" },
      { l: "Total Dynamic Head (TDH)", v: "82.4 m", s: "Static + friction + elevation head" },
      { l: "Daily Water Yield", v: "28.0 m³ / day", s: "Direct solar PV pumping yield" }
    ];

    metrics.forEach((m, idx) => {
      const my = rightY + u * 7 + idx * (leftH - u * 9) / metrics.length;
      c.font = `600 ${u * 1.4}px ${SANS}`;
      c.fillStyle = C.onInkMuted;
      c.textAlign = "left";
      c.fillText(m.l, rightX + u * 3, my);
      c.font = `700 ${u * 2.0}px ${SERIF}`;
      c.fillStyle = C.acid;
      c.textAlign = "right";
      c.fillText(m.v, rightX + rightW - u * 3, my);
      c.font = `400 ${u * 1.1}px ${SANS}`;
      c.fillStyle = C.muted;
      c.fillText(m.s, rightX + rightW - u * 3, my + u * 1.6);
    });
  }

  // --- Chapter 6: Feature 4 - Customer & Portfolio Workspace ---
  function drawCustomers(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "Feature 04 · Customer & Portfolio", "Manage clients, sites and pipelines.", "clients, sites", false, lt);

    const vX = isLand ? pad : pad * 0.8;
    const vY = headerBottom + u * 1.5;
    const vW = W - vX * 2;
    const vH = H - vY - pad * 0.7;

    // Multi-Customer Table / Kanban Mockup
    drawCard(c, vX, vY, vW, vH, C.surface, C.line, u * 1.8);

    // Top action bar
    c.font = `700 ${u * 1.8}px ${SANS}`;
    c.fillStyle = C.ink;
    c.fillText("Portfolio Accounts & Sites", vX + u * 3, vY + u * 4.2);

    // "+ Add Customer" button
    const btnW = u * 18, btnH = u * 4;
    drawCard(c, vX + vW - btnW - u * 3, vY + u * 2.2, btnW, btnH, C.acid, null, btnH / 2);
    c.font = `700 ${u * 1.4}px ${SANS}`;
    c.fillStyle = C.ink;
    c.textAlign = "center";
    c.fillText("+ Add Customer", vX + vW - btnW / 2 - u * 3, vY + u * 4.6);

    // Rows of Customers
    const rows = [
      { name: "Rift Valley Horticulture Ltd", site: "Naivasha Farm #2", tariff: "CI1 Industrial", cap: "120 kWp Solar + 80 kWh ESS", stage: "Bankable Proposal Ready", badge: C.battery },
      { name: "Mara Safari Camp & Lodges", site: "Narok Off-Grid Microgrid", tariff: "Off-Grid Hybrid", cap: "45 kWp Solar + 60 kWh ESS", stage: "8,760h Simulation Complete", badge: C.solar },
      { name: "Nairobi Logistics Cold Chain", site: "Embakasi Depo B", tariff: "SC Commercial", cap: "85 kWp Rooftop Grid-Tie", stage: "Supplier Quotes Active", badge: C.grid },
      { name: "Kilifi Cashew Processing", site: "Kilifi Main Facility", tariff: "CI2 High Voltage", cap: "250 kWp + Diesel Sync", stage: "Site Survey In Progress", badge: C.muted }
    ];

    const rowH = (vH - u * 10) / rows.length;
    rows.forEach((r, idx) => {
      const ry = vY + u * 8 + idx * rowH;
      const rp = expoOut(seg(lt, 0.4 + idx * 0.18, 1.2 + idx * 0.18));
      c.save();
      c.globalAlpha = rp;
      c.fillStyle = idx % 2 === 0 ? C.soft : C.surface;
      c.fillRect(vX + u, ry, vW - u * 2, rowH);

      c.font = `700 ${u * 1.8}px ${SANS}`;
      c.fillStyle = C.ink;
      c.textAlign = "left";
      c.fillText(r.name, vX + u * 3, ry + rowH * 0.38);

      c.font = `500 ${u * 1.4}px ${SANS}`;
      c.fillStyle = C.muted;
      c.fillText(`${r.site} · Tariff: ${r.tariff}`, vX + u * 3, ry + rowH * 0.72);

      // System spec
      c.font = `600 ${u * 1.5}px ${SANS}`;
      c.fillStyle = C.moss;
      c.textAlign = isLand ? "center" : "left";
      c.fillText(r.cap, isLand ? vX + vW * 0.58 : vX + u * 3, ry + rowH * 0.52);

      // Status Pill
      const spW = u * 24, spH = u * 3.4;
      const spX = vX + vW - spW - u * 3;
      const spY = ry + (rowH - spH) / 2;
      drawCard(c, spX, spY, spW, spH, C.ink, null, spH / 2);
      c.font = `600 ${u * 1.2}px ${SANS}`;
      c.fillStyle = r.badge;
      c.textAlign = "center";
      c.fillText(r.stage, spX + spW / 2, spY + spH * 0.64);
      c.restore();
    });
  }

  // --- Chapter 7: Feature 5 - Bankable Proposal & 1-Click BOM ---
  function drawProposal(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "Feature 05 · Bankable Proposals", "Board-ready documents in Word and PDF.", "Word and PDF", false, lt);

    const vX = isLand ? pad : pad * 0.8;
    const vY = headerBottom + u * 1.5;
    const vW = W - vX * 2;
    const vH = H - vY - pad * 0.7;

    // Document Card Mockup (Center)
    const docW = Math.min(vW * 0.65, u * 72);
    const docH = vH;
    const docX = (W - docW) / 2;
    const docY = vY;

    const dp = backOut(seg(lt, 0.4, 1.2), 1.2);
    c.save();
    c.globalAlpha = clamp(dp * 1.4);
    drawCard(c, docX, docY, docW, docH, C.surface, C.line, u * 1.8);

    // Document Header
    drawLogoMark(c, docX + u * 4.5, docY + u * 4.5, u * 4.2, C.moss, 14);
    c.font = `700 ${u * 2.2}px ${SERIF}`;
    c.fillStyle = C.ink;
    c.textAlign = "left";
    c.fillText("SOLAR FEASIBILITY & INVESTMENT PROPOSAL", docX + u * 8, docY + u * 4.8);

    c.strokeStyle = C.line;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(docX + u * 3, docY + u * 8);
    c.lineTo(docX + docW - u * 3, docY + u * 8);
    c.stroke();

    // Bill of Materials Schedule Table inside Document
    c.font = `700 ${u * 1.5}px ${SANS}`;
    c.fillStyle = C.muted;
    c.fillText("ENGINEERING BILL OF MATERIALS (BOM)", docX + u * 4, docY + u * 11);

    const boms = [
      { item: "Tier-1 Bifacial PV Modules", spec: "Jinko Tiger Neo 620W N-Type", qty: "27 pcs", status: "EPRA Compliant" },
      { item: "Hybrid Solar Inverter", spec: "Deye / Growatt 15kW Three-Phase", qty: "1 unit", status: "Smart BMS Synced" },
      { item: "Lithium Energy Storage", spec: "LiFePO4 51.2V 6.0 kWh Rack Unit", qty: "1 pack", status: "6,000 Cycles" },
      { item: "DC/AC Switchgear & Protection", spec: "Type II SPD, DC Breakers, Earthing", qty: "1 lot", status: "Kenyan Grid Code" },
      { item: "Aluminium Mounting System", spec: "Kliplok Rooftop Non-Penetrative", qty: "1 lot", status: "Wind Certified" }
    ];

    boms.forEach((b, idx) => {
      const by = docY + u * 14 + idx * u * 4.2;
      c.font = `600 ${u * 1.4}px ${SANS}`;
      c.fillStyle = C.ink;
      c.fillText(b.item, docX + u * 4, by);
      c.font = `400 ${u * 1.3}px ${SANS}`;
      c.fillStyle = C.muted;
      c.fillText(b.spec, docX + u * 4, by + u * 1.6);
      c.font = `700 ${u * 1.4}px ${SANS}`;
      c.fillStyle = C.moss;
      c.textAlign = "right";
      c.fillText(b.qty, docX + docW - u * 4, by);
      c.textAlign = "left";
    });

    // 1-Click Export Badges at Bottom
    const badgeY = docY + docH - u * 6;
    drawCard(c, docX + u * 4, badgeY, u * 20, u * 4.2, C.acid, null, u * 0.8);
    c.font = `700 ${u * 1.4}px ${SANS}`;
    c.fillStyle = C.ink;
    c.fillText("⬇ Export Word (.docx)", docX + u * 6, badgeY + u * 2.6);

    drawCard(c, docX + u * 26, badgeY, u * 18, u * 4.2, C.ink, null, u * 0.8);
    c.font = `700 ${u * 1.4}px ${SANS}`;
    c.fillStyle = C.paper;
    c.fillText("⬇ Export PDF", docX + u * 28.5, badgeY + u * 2.6);

    c.restore();
  }

  // --- Chapter 8: Feature 6 - Standardized Supplier Quote RFP ---
  function drawQuotes(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "Feature 06 · Supplier RFP Normalizer", "Compare installer quotes on one basis.", "one basis", true, lt);

    const vX = isLand ? pad : pad * 0.8;
    const vY = headerBottom + u * 1.5;
    const vW = W - vX * 2;
    const vH = H - vY - pad * 0.7;

    const quotes = [
      { name: "Supplier A (EPC Alpha)", tot: "KES 2.48M", per: 18.6, tier: "Tier 2 Inverter · 5yr Warranty", hi: false },
      { name: "Supplier B (Apex Renewables) ✓", tot: "KES 2.24M", per: 14.9, tier: "Tier 1 Panels & Inverter · 10yr Warranty", hi: true },
      { name: "Supplier C (SolCo Ltd)", tot: "KES 2.61M", per: 21.3, tier: "Unspecified Battery BMS · 3yr Warranty", hi: false }
    ];

    const qH = (vH - u * 3) / 3;
    quotes.forEach((q, idx) => {
      const qy = vY + idx * (qH + u * 1.2);
      const qp = backOut(seg(lt, 0.4 + idx * 0.22, 1.2 + idx * 0.22), 1.3);

      c.save();
      c.globalAlpha = clamp(qp * 1.4);
      drawCard(c, vX, qy, vW, qH, q.hi ? C.acid : C.panel, q.hi ? C.acid : C.panelBorder, u * 1.6);

      // Name & Total
      c.font = `700 ${u * 2.2}px ${SANS}`;
      c.fillStyle = q.hi ? C.ink : C.paper;
      c.textAlign = "left";
      c.fillText(q.name, vX + u * 3.5, qy + qH * 0.38);

      c.font = `500 ${u * 1.5}px ${SANS}`;
      c.fillStyle = q.hi ? C.moss : C.onInkMuted;
      c.fillText(`${q.tot} turnkey total · ${q.tier}`, vX + u * 3.5, qy + qH * 0.72);

      // Levelized Cost / kWh
      c.font = `700 ${u * 4.4}px ${SERIF}`;
      c.fillStyle = q.hi ? C.ink : C.paper;
      c.textAlign = "right";
      c.fillText(`${q.per.toFixed(1)}`, vX + vW - u * 3.5, qy + qH * 0.45);

      c.font = `600 ${u * 1.4}px ${SANS}`;
      c.fillStyle = q.hi ? C.moss : C.onInkMuted;
      c.fillText("KES / kWh Levelized", vX + vW - u * 3.5, qy + qH * 0.75);

      c.restore();
    });
  }

  // --- Chapter 9: Feature 7 - AI Copilot & Tariff Auditor ---
  function drawCopilot(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "Feature 07 · AI Energy Copilot", "Auditing bills and tariff anomalies.", "tariff anomalies", true, lt);

    const vX = isLand ? pad : pad * 0.8;
    const vY = headerBottom + u * 1.5;
    const vW = W - vX * 2;
    const vH = H - vY - pad * 0.7;

    // Chat Window Layout
    const chatW = Math.min(vW * 0.72, u * 76);
    const chatH = vH;
    const chatX = (W - chatW) / 2;
    const chatY = vY;

    drawCard(c, chatX, chatY, chatW, chatH, C.panel, C.panelBorder, u * 1.8);

    // Chat Header
    c.font = `700 ${u * 1.8}px ${SANS}`;
    c.fillStyle = C.acid;
    c.fillText("🤖 StimaPulse AI Energy Assistant", chatX + u * 3, chatY + u * 4.2);

    // Message 1 (User upload)
    const m1Y = chatY + u * 7;
    drawCard(c, chatX + chatW - u * 34, m1Y, u * 31, u * 5, C.moss, null, u);
    c.font = `500 ${u * 1.4}px ${SANS}`;
    c.fillStyle = C.paper;
    c.textAlign = "left";
    c.fillText("Uploaded: KPLC_Sept_Bill_2026.pdf", chatX + chatW - u * 32, m1Y + u * 3.1);

    // Message 2 (Assistant Analysis)
    const m2Y = m1Y + u * 7;
    const m2H = chatH - u * 22;
    drawCard(c, chatX + u * 3, m2Y, chatW - u * 6, m2H, C.ink2, C.panelBorder, u * 1.2);

    c.font = `700 ${u * 1.6}px ${SANS}`;
    c.fillStyle = C.acid;
    c.fillText("⚡ Bill Audit Findings & Tariff Anomaly Detected:", chatX + u * 5, m2Y + u * 3.8);

    const findings = [
      "• Optical Scanner parsed: Peak demand = 42 kVA, Consumption = 14,800 kWh",
      "• Anomaly Detected: Power Factor is 0.81 (Below KPLC 0.90 threshold)",
      "• Monthly Penalty Incurred: KES 18,450 / month in reactive power fines",
      "• Recommendation: Install automatic capacitor bank (Payback: 2.1 months)",
      "• Solar Strategy: Sizing 35 kWp array will cut peak demand charge by 44%"
    ];

    findings.forEach((f, idx) => {
      c.font = `500 ${u * 1.4}px ${SANS}`;
      c.fillStyle = idx === 1 || idx === 2 ? C.danger : C.onInkSoft;
      c.fillText(f, chatX + u * 5, m2Y + u * 7.5 + idx * u * 3.2);
    });
  }

  // --- Chapter 10: The Executive Value Proposition (ROI Waterfall) ---
  function drawValue(c, lt) {
    const isLand = layoutMode === "land";
    const headerBottom = drawHeader(c, "The Value Proposition", "Why StimaPulse Matters: The Financial ROI.", "Financial ROI", true, lt);

    const vX = isLand ? pad : pad * 0.8;
    const vY = headerBottom + u * 1.5;
    const vW = W - vX * 2;
    const vH = H - vY - pad * 0.7;

    // Financial Waterfall Chart: Grid OPEX -> Solar Savings -> Diesel Elimination -> Net Margin Gain
    const cardW = isLand ? (vW - u * 3) / 2 : vW;
    const cardH = isLand ? vH : (vH - u * 2) / 2;

    // Card 1: Annual Cash Comparison
    drawCard(c, vX, vY, cardW, cardH, C.panel, C.panelBorder, u * 1.8);
    c.font = `700 ${u * 1.6}px ${SANS}`;
    c.fillStyle = C.acid;
    c.fillText("ANNUAL ENERGY OPEX COMPARISON", vX + u * 3, vY + u * 3.5);

    // Bars
    const barW = (cardW - u * 12) / 2;
    const b1H = cardH * 0.55;
    const b2H = b1H * 0.17; // 83% drop

    // Before
    const b1X = vX + u * 4;
    const b1Y = vY + cardH - u * 6 - b1H;
    rr(c, b1X, b1Y, barW, b1H, u);
    c.fillStyle = C.danger;
    c.fill();
    c.font = `700 ${u * 2.2}px ${SERIF}`;
    c.fillStyle = C.paper;
    c.textAlign = "center";
    c.fillText("KES 720,000", b1X + barW / 2, b1Y - u * 1.5);
    c.font = `600 ${u * 1.4}px ${SANS}`;
    c.fillStyle = C.onInkMuted;
    c.fillText("Without Solar (Grid + Diesel)", b1X + barW / 2, vY + cardH - u * 3);

    // After StimaPulse
    const b2X = vX + u * 8 + barW;
    const b2Y = vY + cardH - u * 6 - b2H;
    rr(c, b2X, b2Y, barW, b2H, u);
    c.fillStyle = C.acid;
    c.fill();
    c.font = `700 ${u * 2.2}px ${SERIF}`;
    c.fillStyle = C.acid;
    c.fillText("KES 120,800", b2X + barW / 2, b2Y - u * 1.5);
    c.font = `600 ${u * 1.4}px ${SANS}`;
    c.fillStyle = C.paper;
    c.fillText("With StimaPulse Solar", b2X + barW / 2, vY + cardH - u * 3);

    // Card 2: 25-Year Cumulative Net Return
    const c2X = isLand ? vX + cardW + u * 3 : vX;
    const c2Y = isLand ? vY : vY + cardH + u * 2;

    drawCard(c, c2X, c2Y, cardW, cardH, C.panel, C.panelBorder, u * 1.8);
    c.font = `700 ${u * 1.6}px ${SANS}`;
    c.fillStyle = C.paper;
    c.textAlign = "left";
    c.fillText("25-YEAR CUMULATIVE VALUE PROPOSITION", c2X + u * 3, c2Y + u * 3.5);

    const values = [
      { l: "Net Lifetime Savings", v: "+ KES 14,820,000", c: C.acid },
      { l: "Internal Rate of Return (IRR)", v: "31.4%", c: C.battery },
      { l: "Breakeven Payback Horizon", v: "3.7 Years", c: C.paper },
      { l: "Diesel Fuel Eliminated", v: "18,400 Litres", c: C.solar },
      { l: "Carbon Emissions Avoided", v: "49.6 Tonnes CO₂e", c: C.water }
    ];

    values.forEach((v, idx) => {
      const vy = c2Y + u * 7 + idx * (cardH - u * 9) / values.length;
      c.font = `600 ${u * 1.5}px ${SANS}`;
      c.fillStyle = C.onInkMuted;
      c.textAlign = "left";
      c.fillText(v.l, c2X + u * 3, vy);

      c.font = `700 ${u * 2.4}px ${SERIF}`;
      c.fillStyle = v.c;
      c.textAlign = "right";
      c.fillText(v.v, c2X + cardW - u * 3, vy);
    });
  }

  // --- Chapter 11: Commercial Launch & Call to Action ---
  function drawLaunch(c, lt) {
    const isLand = layoutMode === "land";
    const cx = W / 2, cy = H * 0.36;

    // Animated Sunburst / Acid Pulse
    const beat = 1 + Math.sin(lt * 4) * 0.05;
    c.save();
    c.fillStyle = C.acid;
    c.globalAlpha = 0.65;
    c.beginPath();
    c.arc(cx, cy, u * 16 * beat, 0, Math.PI * 2);
    c.fill();
    c.restore();

    drawLogoMark(c, cx, cy, u * 18, C.moss, 14);

    c.font = `700 ${u * 5.2}px ${SERIF}`;
    c.fillStyle = C.ink;
    c.textAlign = "center";
    c.fillText("Start with this month's bill.", cx, cy + u * 15);

    c.font = `500 ${u * 2.2}px ${SANS}`;
    c.fillStyle = C.muted;
    c.fillText("Preliminary calculations take 60 seconds. Free, no sign-up required.", cx, cy + u * 20);

    // Huge Launch CTA Button
    const btnW = Math.min(W * 0.8, u * 50);
    const btnH = u * 6.5;
    const btnX = cx - btnW / 2;
    const btnY = cy + u * 24;

    const bp = backOut(seg(lt, 0.4, 1.2), 1.5);
    c.save();
    c.translate(cx, btnY + btnH / 2);
    c.scale(bp, bp);
    c.translate(-cx, -(btnY + btnH / 2));

    drawCard(c, btnX, btnY, btnW, btnH, C.acid, null, btnH / 2);
    c.shadowColor = C.acidDeep;
    c.shadowBlur = 24;
    c.font = `700 ${u * 2.4}px ${SANS}`;
    c.fillStyle = C.ink;
    c.textAlign = "center";
    c.fillText("Try the Free Calculator  →  stimapulse.com", cx, btnY + btnH * 0.62);
    c.restore();
  }

  // --- Render Master Pipeline ---
  function renderAt(t) {
    t = clamp(t, 0, DURATION - 0.001);
    const chapter = CHAPTERS.find((ch) => t >= ch.s && t < ch.e) || CHAPTERS[CHAPTERS.length - 1];

    // Background
    ctx.fillStyle = chapter.bg;
    ctx.fillRect(0, 0, W, H);

    // Draw scene
    const lt = t - chapter.s;
    ctx.save();
    chapter.draw(ctx, lt);
    ctx.restore();

    // Top progress bar
    ctx.fillStyle = C.acid;
    ctx.fillRect(0, 0, W * (t / DURATION), Math.max(3, u * 0.4));

    // Update Subtitles DOM
    updateSubtitles(t);
  }

  // --- Subtitles Karaoke Engine ---
  const subtitlesContainer = document.getElementById("subtitles-container");
  const subtitlesText = document.getElementById("subtitles-text");
  const liveChapterLabel = document.getElementById("live-chapter-label");

  function updateSubtitles(t) {
    const curChapter = CHAPTERS.find((ch) => t >= ch.s && t < ch.e) || CHAPTERS[0];
    if (liveChapterLabel) {
      liveChapterLabel.textContent = curChapter.label;
    }

    const curSub = TOKENIZED_SUBS.find((s) => t >= s.s && t <= s.e);
    if (!curSub) {
      subtitlesContainer.classList.add("hidden");
      return;
    }

    subtitlesContainer.classList.remove("hidden");
    const html = curSub.tokenWords.map((token) => {
      let cls = "future-word";
      if (t >= token.e) cls = "past-word";
      else if (t >= token.s && t < token.e) cls = "active-word";
      return `<span class="${cls}">${token.w}</span>`;
    }).join(" ");

    subtitlesText.innerHTML = html;
  }

  // --- Web Audio Synthesizer (Zero Dependencies) ---
  let audioCtx = null;
  let isSoundOn = false;
  let synthTimer = null;

  function initAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playTone(freq, time, dur, type = "sine", gainVal = 0.08) {
    if (!isSoundOn || !audioCtx) return;
    try {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);

      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(gainVal, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(time);
      osc.stop(time + dur);
    } catch {
      // Audio node failure fallback
    }
  }

  function startAmbientSynth() {
    if (!audioCtx || !isSoundOn) return;
    const chords = [
      [220, 277.18, 329.63], // A maj
      [196, 246.94, 293.66], // G maj
      [164.81, 207.65, 246.94], // E min
      [220, 261.63, 329.63] // A min
    ];

    let chordIdx = 0;
    const tick = () => {
      if (!isSoundOn) return;
      const now = audioCtx.currentTime;
      const triad = chords[chordIdx % chords.length];
      chordIdx++;

      triad.forEach((freq, i) => {
        playTone(freq, now + i * 0.15, 1.8, "sine", 0.04);
      });
      // Arpeggio note
      playTone(triad[0] * 2, now + 0.6, 0.8, "triangle", 0.03);

      synthTimer = setTimeout(tick, 1400);
    };
    tick();
  }

  // --- Interactive Player HUD & Events ---
  const btnPlay = document.getElementById("btn-play");
  const btnRestart = document.getElementById("btn-restart");
  const btnSpeed = document.getElementById("btn-speed");
  const btnCC = document.getElementById("btn-cc");
  const btnSound = document.getElementById("btn-sound");
  const btnSnapshot = document.getElementById("btn-snapshot");
  const timeDisplay = document.getElementById("time-display");
  const timeline = document.getElementById("timeline");
  const timelineProgress = document.getElementById("timeline-progress");
  const timelineMarkers = document.getElementById("timeline-markers");
  const chapterSelect = document.getElementById("chapter-select");
  const tourViewport = document.getElementById("tour-viewport");
  const aspectControl = document.getElementById("aspect-control");

  let currentTime = 0;
  let isPlaying = true;
  let playbackSpeed = 1.0;
  let lastTimestamp = performance.now();

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }

  // Populate Chapter Select & Markers
  CHAPTERS.forEach((ch, idx) => {
    const opt = document.createElement("option");
    opt.value = ch.s;
    opt.textContent = ch.label;
    chapterSelect.appendChild(opt);

    const m = document.createElement("div");
    m.className = "timeline-marker";
    m.style.left = `${(ch.s / DURATION) * 100}%`;
    timelineMarkers.appendChild(m);
  });

  chapterSelect.addEventListener("change", (e) => {
    currentTime = parseFloat(e.target.value);
    renderAt(currentTime);
  });

  // Play / Pause
  btnPlay.addEventListener("click", () => {
    isPlaying = !isPlaying;
    btnPlay.textContent = isPlaying ? "Pause" : "Play";
    if (isPlaying) {
      lastTimestamp = performance.now();
    }
  });

  // Restart
  btnRestart.addEventListener("click", () => {
    currentTime = 0;
    isPlaying = true;
    btnPlay.textContent = "Pause";
    lastTimestamp = performance.now();
  });

  // Playback Speed
  const speeds = [1.0, 1.25, 1.5, 2.0];
  let speedIdx = 0;
  btnSpeed.addEventListener("click", () => {
    speedIdx = (speedIdx + 1) % speeds.length;
    playbackSpeed = speeds[speedIdx];
    btnSpeed.textContent = `${playbackSpeed}×`;
  });

  // Subtitles Toggle
  let subtitlesVisible = true;
  btnCC.addEventListener("click", () => {
    subtitlesVisible = !subtitlesVisible;
    btnCC.setAttribute("aria-pressed", String(subtitlesVisible));
    subtitlesContainer.style.display = subtitlesVisible ? "block" : "none";
  });

  // Sound Synth Toggle
  btnSound.addEventListener("click", () => {
    initAudio();
    isSoundOn = !isSoundOn;
    btnSound.setAttribute("aria-pressed", String(isSoundOn));
    btnSound.textContent = isSoundOn ? "Sound On" : "Sound Off";
    if (isSoundOn) {
      startAmbientSynth();
    } else if (synthTimer) {
      clearTimeout(synthTimer);
    }
  });

  // Snapshot PNG export
  btnSnapshot.addEventListener("click", () => {
    const link = document.createElement("a");
    link.download = `stimapulse-launch-tour-frame-${currentTime.toFixed(1)}s.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  });

  // Scrubbing
  timeline.addEventListener("click", (e) => {
    const rect = timeline.getBoundingClientRect();
    const pos = clamp((e.clientX - rect.left) / rect.width);
    currentTime = pos * DURATION;
    renderAt(currentTime);
  });

  // Aspect ratio switcher
  aspectControl.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const fmt = btn.dataset.aspect;
    tourViewport.dataset.format = fmt;
    for (const b of aspectControl.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
    const dims = {
      landscape: [1920, 1080],
      portrait: [1080, 1920],
      square: [1080, 1080],
      feed: [1080, 1350]
    }[fmt];
    updateLayout(dims[0], dims[1]);
    renderAt(currentTime);
  });

  // Main animation loop
  function loop(now) {
    if (isPlaying) {
      const dt = (now - lastTimestamp) / 1000;
      currentTime += dt * playbackSpeed;
      if (currentTime >= DURATION) {
        currentTime = 0; // loop
      }
      renderAt(currentTime);

      // Update timeline UI
      const prog = (currentTime / DURATION) * 100;
      timelineProgress.style.width = `${prog}%`;
      timeDisplay.textContent = `${formatTime(currentTime)} / ${formatTime(DURATION)}`;

      // Update chapter dropdown
      const activeCh = CHAPTERS.find((ch) => currentTime >= ch.s && currentTime < ch.e);
      if (activeCh && chapterSelect.value != activeCh.s) {
        chapterSelect.value = activeCh.s;
      }
    }
    lastTimestamp = now;
    requestAnimationFrame(loop);
  }

  // --- Bootloader & Export API ---
  const q = new URLSearchParams(location.search);
  const isRender = q.has("render");

  async function boot() {
    await Promise.all([
      document.fonts.load("700 40px Gelasio"),
      document.fonts.load("italic 700 40px Gelasio"),
      document.fonts.load("700 40px Inter"),
      document.fonts.load("500 40px Inter")
    ]);
    await document.fonts.ready;

    const w = +q.get("w") || 1920;
    const h = +q.get("h") || 1080;
    updateLayout(w, h);

    // Global hooks for headless Playwright renderers
    window.TOUR = {
      duration: DURATION,
      fps: FPS,
      chapters: CHAPTERS.map((c) => ({ id: c.id, label: c.label, s: c.s, e: c.e }))
    };
    window.renderAt = (t) => {
      renderAt(t);
    };
    window.resizeTour = (newW, newH) => {
      updateLayout(newW, newH);
    };
    window.__ready = true;

    if (isRender) {
      document.body.classList.add("autohide-hud");
      return;
    }

    if (q.has("t")) {
      currentTime = +q.get("t");
      renderAt(currentTime);
      isPlaying = false;
      btnPlay.textContent = "Play";
      return;
    }

    renderAt(0);
    lastTimestamp = performance.now();
    requestAnimationFrame(loop);
  }

  boot();
})();
