import sharp from "sharp";

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_SAVED_BYTES = 256 * 1024;
const PNG_PREFIX = "data:image/png;base64,";

/** Store only decoded, resized PNG pixels; discard original files and metadata. */
export async function normalizeOrganizationLogo(bytes: Uint8Array, contentType: string): Promise<string> {
  if (!bytes.length || bytes.length > MAX_LOGO_BYTES) throw new Error("Choose a logo smaller than 2 MB.");
  if (!["image/png", "image/jpeg"].includes(contentType)) throw new Error("Choose a PNG or JPG image.");
  try {
    const image = sharp(bytes, { limitInputPixels: 4_000_000, failOn: "warning" });
    const metadata = await image.metadata();
    const expected = contentType === "image/png" ? "png" : "jpeg";
    if (metadata.format !== expected || (metadata.pages ?? 1) !== 1) throw new Error("Invalid logo format");
    const png = await image.rotate().resize(400, 400, { fit: "inside", withoutEnlargement: true })
      .png({ compressionLevel: 9 }).toBuffer();
    if (png.length > MAX_SAVED_BYTES) throw new Error("Logo too detailed");
    return PNG_PREFIX + png.toString("base64");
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
