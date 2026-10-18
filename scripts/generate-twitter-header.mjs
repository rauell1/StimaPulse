import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const dir = path.join(process.cwd(), "public", "visuals", "x");
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

const svg = `
<svg width="1500" height="500" viewBox="0 0 1500 500" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#13241F" />
      <stop offset="100%" stop-color="#0A1411" />
    </linearGradient>
    <linearGradient id="pulse" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#275D4A" />
      <stop offset="50%" stop-color="#D9F95F" />
      <stop offset="100%" stop-color="#275D4A" />
    </linearGradient>
  </defs>

  <!-- Background -->
  <rect width="1500" height="500" fill="url(#bg)" />

  <!-- Subtle Engineering Grid Lines -->
  <g stroke="rgba(255,255,255,0.05)" stroke-width="1">
    <line x1="0" y1="100" x2="1500" y2="100" />
    <line x1="0" y1="200" x2="1500" y2="200" />
    <line x1="0" y1="300" x2="1500" y2="300" />
    <line x1="0" y1="400" x2="1500" y2="400" />
    <line x1="300" y1="0" x2="300" y2="500" />
    <line x1="600" y1="0" x2="600" y2="500" />
    <line x1="900" y1="0" x2="900" y2="500" />
    <line x1="1200" y1="0" x2="1200" y2="500" />
  </g>

  <!-- Left Side: Brand & Value Proposition (Offset right to clear avatar on bottom-left) -->
  <g transform="translate(360, 105)">
    <!-- Tag Pill -->
    <rect x="0" y="0" width="280" height="34" rx="17" fill="rgba(39,93,74,0.4)" stroke="#275D4A" stroke-width="1.5" />
    <circle cx="18" cy="17" r="5" fill="#D9F95F" />
    <text x="32" y="22" fill="#D9F95F" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="700" letter-spacing="0.08em">CLEAN ENERGY DECISION PLATFORM</text>

    <!-- Main Title -->
    <text x="0" y="92" fill="#FFFFFF" font-family="Georgia, serif" font-size="56" font-weight="bold" letter-spacing="-0.02em">
      StimaPulse
    </text>

    <!-- Subtitle -->
    <text x="0" y="140" fill="#DCE3DE" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="400">
      Turn your KPLC bill into bankable solar &amp; battery proposals.
    </text>

    <!-- Feature Pillars -->
    <g transform="translate(0, 190)" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="600" fill="#A4B8AF">
      <text x="0" y="0">⚡ EPRA TOU Tariff Engine</text>
      <text x="240" y="0">⚡ Hourly BESS Dispatch</text>
      <text x="480" y="0">⚡ Bankable Word &amp; PDF</text>
    </g>

    <!-- Bottom URL Callout -->
    <text x="0" y="255" fill="#5C6B64" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="500">
      stimapulse.com  ·  Nairobi, Kenya  ·  @StimaPulse
    </text>
  </g>

  <!-- Right Side: Graphic Visual (Stylized S Pulse Mark + Tariff Wave) -->
  <g transform="translate(1180, 130)">
    <circle cx="120" cy="120" r="110" fill="rgba(39,93,74,0.15)" stroke="rgba(217,249,95,0.2)" stroke-width="1.5" />
    
    <!-- Stylized Pulse Path -->
    <path d="M20 120 L70 120 L90 60 L120 180 L145 90 L165 140 L180 120 L220 120" 
          fill="none" stroke="url(#pulse)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />

    <!-- StimaPulse S Logo Mark Overlay -->
    <g transform="translate(85, 85) scale(0.7)">
      <path d="M74 18H43C15 18 14 53 35 53L44 42L69 61C89 77 73 82 60 82H24"
            stroke="#D9F95F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" fill="none" />
    </g>
  </g>
</svg>
`;

await sharp(Buffer.from(svg))
  .png()
  .toFile(path.join(dir, "twitter-header-1500x500.png"));

console.log("Banner generated successfully at public/visuals/x/twitter-header-1500x500.png");
