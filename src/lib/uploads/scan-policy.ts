export const SCAN_MAX_ATTEMPTS = 3;
export const SCAN_LEASE_MS = 300_000;
export const SCAN_MAX_BYTES = 20 * 1024 * 1024;
export function isVerifiedClean(asset: { scanStatus: string; scanVerifiedAt?: Date | null }) {
  return asset.scanStatus === "clean" && Boolean(asset.scanVerifiedAt);
}
export function scanMessage(status: string) {
  if (status === "infected") return "This file was rejected by the malware scanner.";
  if (status === "failed") return "Security scanning failed after repeated attempts. Contact support or upload the file again.";
  return "Waiting for security scanning. Analysis will start after the file passes. The scanner may be offline.";
}
