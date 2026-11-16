import { svgToPng } from "@/lib/reports/rasterize";

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_SAVED_BYTES = 256 * 1024;
const MAX_INPUT_PIXELS = 4_000_000;
const MAX_SIDE = 400;
const PNG_PREFIX = "data:image/png;base64,";

/*
 * Logos are decoded and re-encoded through resvg (WebAssembly), which runs on
 * Node and on Cloudflare Workers. The headers are parsed here first so that
 * only a single-frame PNG or baseline/progressive JPEG of a sane size reaches
 * the decoder, and so that the JPEG camera orientation can be applied.
 */

interface ImageInfo { format: "png" | "jpeg"; width: number; height: number; orientation: number }

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  return table;
})();
function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function readPng(bytes: Uint8Array): ImageInfo {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 33 || signature.some((value, i) => bytes[i] !== value)) throw new Error("Not a PNG");
  let offset = 8, width = 0, height = 0, sawData = false, ended = false, first = true;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset), type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    if (end > bytes.length) throw new Error("Truncated PNG");
    if (view.getUint32(offset + 8 + length) !== crc32(bytes, offset + 4, offset + 8 + length)) throw new Error("Corrupt PNG");
    if (first && type !== "IHDR") throw new Error("Corrupt PNG");
    if (type === "IHDR") { width = view.getUint32(offset + 8); height = view.getUint32(offset + 12); }
    if (type === "acTL") throw new Error("Animated PNG"); // more than one frame
    if (type === "IDAT") sawData = true;
    first = false; offset = end;
    if (type === "IEND") { ended = true; break; }
  }
  if (!width || !height || !sawData || !ended) throw new Error("Corrupt PNG");
  return { format: "png", width, height, orientation: 1 };
}

function exifOrientation(bytes: Uint8Array, start: number, length: number): number {
  const exif = bytes.subarray(start, start + length);
  if (String.fromCharCode(...exif.subarray(0, 4)) !== "Exif" || exif.length < 14) return 1;
  const tiff = 6, view = new DataView(exif.buffer, exif.byteOffset, exif.byteLength);
  const little = exif[tiff] === 0x49;
  if (!little && exif[tiff] !== 0x4d) return 1;
  const ifd = tiff + view.getUint32(tiff + 4, little);
  if (ifd + 2 > exif.length) return 1;
  const entries = view.getUint16(ifd, little);
  for (let i = 0; i < entries; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > exif.length) break;
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

function readJpeg(bytes: Uint8Array): ImageInfo {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("Not a JPEG");
  let offset = 2, width = 0, height = 0, orientation = 1;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("Corrupt JPEG");
    const marker = bytes[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break; // end of image / start of scan
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2 || offset + 2 + length > bytes.length) throw new Error("Truncated JPEG");
    if (marker === 0xe1) orientation = exifOrientation(bytes, offset + 4, length - 2);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) { height = (bytes[offset + 5] << 8) | bytes[offset + 6]; width = (bytes[offset + 7] << 8) | bytes[offset + 8]; }
    offset += 2 + length;
  }
  if (!width || !height) throw new Error("Corrupt JPEG");
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) throw new Error("Truncated JPEG");
  return { format: "jpeg", width, height, orientation };
}

/** Source pixels to upright display pixels, for each EXIF orientation. */
function orientationMatrix(orientation: number, w: number, h: number): string | null {
  switch (orientation) {
    case 2: return `matrix(-1 0 0 1 ${w} 0)`;
    case 3: return `matrix(-1 0 0 -1 ${w} ${h})`;
    case 4: return `matrix(1 0 0 -1 0 ${h})`;
    case 5: return `matrix(0 1 1 0 0 0)`;
    case 6: return `matrix(0 1 -1 0 ${h} 0)`;
    case 7: return `matrix(0 -1 -1 0 ${h} ${w})`;
    case 8: return `matrix(0 -1 1 0 0 ${w})`;
    default: return null;
  }
}

/** Store only decoded, resized PNG pixels; discard original files and metadata. */
export async function normalizeOrganizationLogo(bytes: Uint8Array, contentType: string): Promise<string> {
  if (!bytes.length || bytes.length > MAX_LOGO_BYTES) throw new Error("Choose a logo smaller than 2 MB.");
  if (!["image/png", "image/jpeg"].includes(contentType)) throw new Error("Choose a PNG or JPG image.");
  try {
    const info = contentType === "image/png" ? readPng(bytes) : readJpeg(bytes);
    if (info.width * info.height > MAX_INPUT_PIXELS) throw new Error("Logo too large");
    const swapped = info.orientation >= 5;
    const displayW = swapped ? info.height : info.width, displayH = swapped ? info.width : info.height;
    const scale = Math.min(1, MAX_SIDE / displayW, MAX_SIDE / displayH);
    const outW = Math.max(1, Math.round(displayW * scale)), outH = Math.max(1, Math.round(displayH * scale));
    const transform = orientationMatrix(info.orientation, info.width, info.height);
    const href = `data:image/${info.format};base64,${Buffer.from(bytes).toString("base64")}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${outW}" height="${outH}" viewBox="0 0 ${displayW} ${displayH}">` +
      `<image width="${info.width}" height="${info.height}" preserveAspectRatio="none" image-rendering="optimizeQuality"${transform ? ` transform="${transform}"` : ""} xlink:href="${href}"/></svg>`;
    const png = await svgToPng(svg);
    if (png.length > MAX_SAVED_BYTES) throw new Error("Logo too detailed");
    return PNG_PREFIX + Buffer.from(png).toString("base64");
  } catch {
    throw new Error("This image could not be used. Try a smaller, standard PNG or JPG logo.");
  }
}

/** Hidden form fields are untrusted too; revalidate retained uploaded logos. */
export async function validateSavedLogo(value: string): Promise<string> {
  const encoded = value.slice(PNG_PREFIX.length);
  if (!value.startsWith(PNG_PREFIX) || encoded.length > Math.ceil(MAX_SAVED_BYTES / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error("Choose your logo again.");
  return normalizeOrganizationLogo(Buffer.from(encoded, "base64"), "image/png");
}
