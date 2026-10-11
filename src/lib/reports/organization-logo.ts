export interface DocumentLogo { dataUrl: string; width: number; height: number }

/** No remote fetches. Embed only bounded PNGs already stored in branding settings. */
export function documentLogo(value?: string | null): DocumentLogo | undefined {
  if (!value?.startsWith("data:image/png;base64,") || value.length > 350_000) return;
  const bytes = Buffer.from(value.slice("data:image/png;base64,".length), "base64");
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || bytes.toString("ascii", 12, 16) !== "IHDR") return;
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (!width || !height || width > 400 || height > 400) return;
  return { dataUrl: value, width, height };
}
