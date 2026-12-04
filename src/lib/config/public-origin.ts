/** One origin for communication links, metadata and public brand assets. */
export function publicAppOrigin(contextUrl?: string): string {
  const value = process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_MARKETING_URL || contextUrl ||
    "https://stimapulse.com";
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Public app origin must be an HTTP or HTTPS URL without credentials.");
  }
  return url.origin;
}
