import sharp from 'sharp';
import fs from 'fs';

// Ensure directories exist
for (const dir of ['public', 'src/app']) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// SVG Mark with transparent background
const svgMarkTransparent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">
  <g transform="translate(50, 50)">
    <!-- Ink Loop -->
    <rect x="-30" y="-17" width="60" height="34" rx="17" ry="17" transform="rotate(-35)" fill="none" stroke="#13241F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Moss Green Loop -->
    <rect x="-30" y="-17" width="60" height="34" rx="17" ry="17" transform="rotate(35)" fill="none" stroke="#275D4A" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

// SVG Mark with paper (#F5F4ED) background
const svgMarkPaper = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">
  <rect width="100" height="100" rx="22" fill="#F5F4ED"/>
  <g transform="translate(50, 50)">
    <!-- Ink Loop -->
    <rect x="-30" y="-17" width="60" height="34" rx="17" ry="17" transform="rotate(-35)" fill="none" stroke="#13241F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Moss Green Loop -->
    <rect x="-30" y="-17" width="60" height="34" rx="17" ry="17" transform="rotate(35)" fill="none" stroke="#275D4A" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

// Full Horizontal Brand Logo (Mark + Text)
const svgBrandFull = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 80" width="320" height="80">
  <g transform="translate(40, 40)">
    <!-- Ink Loop -->
    <rect x="-24" y="-14" width="48" height="28" rx="14" ry="14" transform="rotate(-35)" fill="none" stroke="#13241F" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Moss Green Loop -->
    <rect x="-24" y="-14" width="48" height="28" rx="14" ry="14" transform="rotate(35)" fill="none" stroke="#275D4A" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <text x="85" y="49" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="28" fill="#13241F" letter-spacing="-0.04em">SafariCharge</text>
  <rect x="255" y="30" width="34" height="22" rx="11" fill="#13241F"/>
  <text x="272" y="45" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="11" fill="#FFFFFF" text-anchor="middle" letter-spacing="0.08em">V2</text>
</svg>`;

// Open Graph (1200x630) image template
const svgOgImage = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect width="1200" height="630" fill="#F5F4ED"/>
  
  <!-- Subtle background pattern decorative circles -->
  <circle cx="1100" cy="100" r="300" fill="#275D4A" opacity="0.04"/>
  <circle cx="100" cy="550" r="250" fill="#D9F95F" opacity="0.25"/>

  <!-- Logo Mark -->
  <g transform="translate(160, 200)">
    <!-- Ink Loop -->
    <rect x="-60" y="-34" width="120" height="68" rx="34" ry="34" transform="rotate(-35)" fill="none" stroke="#13241F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Moss Green Loop -->
    <rect x="-60" y="-34" width="120" height="68" rx="34" ry="34" transform="rotate(35)" fill="none" stroke="#275D4A" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
  </g>

  <!-- Title & Text -->
  <text x="260" y="195" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="52" fill="#13241F" letter-spacing="-0.04em">SafariCharge</text>
  <rect x="580" y="155" width="60" height="40" rx="20" fill="#13241F"/>
  <text x="610" y="182" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="20" fill="#FFFFFF" text-anchor="middle" letter-spacing="0.1em">V2</text>
  
  <text x="100" y="320" font-family="Georgia, serif" font-weight="600" font-size="56" fill="#13241F" letter-spacing="-0.03em">Energy decisions, made clear.</text>
  
  <text x="100" y="400" font-family="system-ui, -apple-system, sans-serif" font-weight="400" font-size="26" fill="#64736D">A focused workspace for planning solar, storage, and EV infrastructure</text>
  <text x="100" y="440" font-family="system-ui, -apple-system, sans-serif" font-weight="400" font-size="26" fill="#64736D">across African markets.</text>
  
  <!-- Pill badge -->
  <rect x="100" y="510" width="220" height="44" rx="8" fill="#13241F"/>
  <text x="210" y="538" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="16" fill="#D9F95F" text-anchor="middle" letter-spacing="0.05em">safaricharge.com</text>
</svg>`;

async function main() {
  console.log('Generating brand assets...');

  // Save SVG files
  fs.writeFileSync('public/logo.svg', svgMarkTransparent.trim());
  fs.writeFileSync('public/logo-paper.svg', svgMarkPaper.trim());
  fs.writeFileSync('public/logo-full.svg', svgBrandFull.trim());

  // Generate PNGs
  const bufferPaper = Buffer.from(svgMarkPaper);
  const bufferTrans = Buffer.from(svgMarkTransparent);
  const bufferOg = Buffer.from(svgOgImage);

  // 512x512 PNGs
  await sharp(bufferPaper).resize(512, 512).png().toFile('public/logo.png');
  await sharp(bufferTrans).resize(512, 512).png().toFile('public/logo-transparent.png');
  await sharp(bufferPaper).resize(180, 180).png().toFile('public/apple-touch-icon.png');
  await sharp(bufferPaper).resize(180, 180).png().toFile('src/app/apple-icon.png');

  // Favicon PNGs
  await sharp(bufferPaper).resize(32, 32).png().toFile('public/favicon-32x32.png');
  await sharp(bufferPaper).resize(16, 16).png().toFile('public/favicon-16x16.png');
  await sharp(bufferPaper).resize(192, 192).png().toFile('src/app/icon.png');
  
  // ICO file (using PNG format inside ico container or direct 32x32 PNG)
  await sharp(bufferPaper).resize(32, 32).png().toFile('src/app/favicon.ico');
  await sharp(bufferPaper).resize(32, 32).png().toFile('public/favicon.ico');

  // OG Social Card (1200x630)
  await sharp(bufferOg).resize(1200, 630).png().toFile('src/app/opengraph-image.png');
  await sharp(bufferOg).resize(1200, 630).png().toFile('public/og-image.png');

  // Web manifest
  const manifest = {
    name: "SafariCharge V2",
    short_name: "SafariCharge",
    description: "Energy decisions, made clear. Plan solar, storage, and EV infrastructure across Africa.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F4ED",
    theme_color: "#13241F",
    icons: [
      { src: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { src: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/logo.png", sizes: "512x512", type: "image/png" }
    ]
  };
  fs.writeFileSync('public/site.webmanifest', JSON.stringify(manifest, null, 2));

  console.log('All brand assets generated successfully!');
}

main().catch(console.error);
